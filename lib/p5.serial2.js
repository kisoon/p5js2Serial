/*!
 * p5.serial2 v0.4.0
 * Arduino <-> p5.js serial communication over the Web Serial API.
 * Works in Chromium browsers (Chrome, Edge, Brave, Opera) — no extra app needed.
 * Built for p5.js 2.x (p5.registerAddon), with a fallback for p5.js 1.x.
 * License: MIT
 *
 *   serial = createSerial();          // 9600 baud
 *   createSerialButton(serial);       // [아두이노 연결] button
 *   serial.updateDatas();             // pick the newest line from Arduino
 *   serial.readDatas(1);              // first value of that line, as text
 *   serial.sendData(mouseX, mouseY);  // send one line to Arduino
 */
(function (root) {
  'use strict';

  const TAG = '[p5.serial2]';
  const VERSION = '0.4.0';

  // USB vendor IDs of Arduino boards and the USB-serial chips used by clones.
  const ARDUINO_FILTERS = [
    { usbVendorId: 0x2341 }, // Arduino (Uno, Mega, Leonardo ...)
    { usbVendorId: 0x2a03 }, // Arduino.org
    { usbVendorId: 0x1a86 }, // WCH CH340/CH341 (most Uno clones)
    { usbVendorId: 0x0403 }, // FTDI
    { usbVendorId: 0x10c4 }, // Silicon Labs CP210x
  ];

  // Errors after which the port is still usable (Web Serial spec).
  const RECOVERABLE_ERRORS = ['BufferOverrunError', 'BreakError', 'FramingError', 'ParityError'];

  const DEFAULTS = {
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: 'none',
    flowControl: 'none',
    bufferSize: 4096, // size of the browser's read buffer
    filters: null, // null = show every port; 'arduino' = only Arduino-like boards; or an array
    bootDelay: 1600, // ms to hold writes after opening (Uno reboots when the port opens)
    maxLineLength: 1024, // longer lines (usually a wrong baud rate) are skipped
    maxWriteQueue: 4096, // max bytes waiting to be sent; extra writes are dropped
    autoReconnect: true, // reopen automatically when the same board is plugged back in
  };

  // Lines with U+FFFD before we suggest checking the baud rate (one stray byte is normal).
  const GARBLED_LINES_BEFORE_HINT = 3;

  // Names from older versions or other serial libraries, and one-letter typos.
  const MOVED_METHODS = {
    readData: 'serial.readDatas(순번)',
    updateData: 'serial.updateDatas()',
    sendDatas: 'serial.sendData(...)',
    lastLine: 'serial.updateDatas()와 serial.readDatas(1)',
    readLine: 'serial.updateDatas()와 serial.readDatas(1)',
    println: 'serial.sendData(...)',
    write: 'serial.sendData(...)',
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function isSupported() {
    return typeof navigator !== 'undefined' && !!navigator.serial;
  }

  function warnUnsupported() {
    let msg = `${TAG} 이 브라우저는 Web Serial API를 지원하지 않습니다. Chrome / Edge / Brave(데스크톱)를 사용하세요.`;
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      msg += ' 또한 페이지가 https:// 또는 http://localhost 에서 열려야 합니다.';
    }
    console.warn(msg);
  }

  // ---------------------------------------------------------------------------
  // Line format: values separated by commas, one message per line.
  // Inside a value, \ , and line breaks are written as \\ \, \n \r.
  // ---------------------------------------------------------------------------

  function formatValue(value) {
    if (typeof value === 'boolean') return value ? '1' : '0'; // Arduino: readDatas(1).toInt()
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw new TypeError(`${TAG} sendData(): ${value}은(는) 보낼 수 없습니다. 숫자가 맞는지 확인하세요.`);
      }
      // Avoid "0.30000000000000004" style output.
      return Number.isInteger(value) ? String(value) : String(Math.round(value * 1e6) / 1e6);
    }
    if (typeof value === 'string') {
      return value.replace(/\0/g, '').replace(/\\/g, '\\\\').replace(/,/g, '\\,')
        .replace(/\n/g, '\\n').replace(/\r/g, '\\r');
    }
    throw new TypeError(`${TAG} sendData(): 숫자, 글자, true/false만 보낼 수 있습니다. (받은 값: ${String(value)})`);
  }

  function encodeData(values) {
    return values.map(formatValue).join(',') + '\n';
  }

  // Never fails: an unknown escape such as "C:\temp" keeps its backslash.
  function decodeData(line) {
    const values = [''];
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === ',') {
        values.push('');
        continue;
      }
      let text = ch;
      if (ch === '\\' && i + 1 < line.length) {
        const next = line[i + 1];
        const escapes = { n: '\n', r: '\r', ',': ',', '\\': '\\' };
        if (next in escapes) {
          text = escapes[next];
          i++;
        }
      }
      values[values.length - 1] += text;
    }
    return values;
  }

  // ---------------------------------------------------------------------------
  // Serial
  // ---------------------------------------------------------------------------
  const allSerials = new Set();

  class Serial {
    constructor(options = {}) {
      this.options = Object.assign({}, DEFAULTS, options);
      this.port = null;
      this.state = 'closed'; // 'closed' | 'opening' | 'open' | 'closing'

      this._encoder = new TextEncoder();
      this._warnedOnce = new Set();
      this._everUpdated = false;
      this._resetReceive();

      this._reader = null;
      this._readLoopDone = null;
      this._closing = false;
      this._epoch = 0;
      this._openingDone = null;
      this._closeDone = null;
      this._activeWrite = null;
      this._connected = false; // true between 'connect' and 'disconnect'

      this._out = []; // [{ bytes, resolve }]
      this._outBytes = 0;
      this._pumpDone = null;
      this._writesAllowedAt = 0;
      this._warnedFull = false;

      this._listeners = {};
      this._lostPortInfo = null;

      if (isSupported()) {
        this._onUsbConnect = (e) => this._handleUsbConnect(e);
        this._onUsbDisconnect = (e) => this._handleUsbDisconnect(e);
        navigator.serial.addEventListener('connect', this._onUsbConnect);
        navigator.serial.addEventListener('disconnect', this._onUsbDisconnect);
      }
      allSerials.add(this);
    }

    static isSupported() {
      return isSupported();
    }

    // ------------------------------------------------------------ connection

    /**
     * Ask the user to pick a port and open it.
     * Must be called from a user action (mousePressed, keyPressed, button click)
     * the first time, because the browser shows a port chooser.
     *   serial.open()                 // 9600 baud
     *   serial.open(115200)
     *   serial.open({ baudRate: 115200, filters: 'arduino' })
     */
    async open(arg) {
      if (!isSupported()) {
        warnUnsupported();
        return false;
      }
      if (typeof arg === 'number') this.options.baudRate = arg;
      else if (arg && typeof arg === 'object') Object.assign(this.options, arg);

      if (this.state === 'open' || this.state === 'opening') return this.state === 'open';

      if (this._busyWarning()) return false;
      const epoch = this._epoch;
      let port;
      try {
        const req = {};
        const filters = this._resolveFilters();
        if (filters) req.filters = filters;
        port = await navigator.serial.requestPort(req);
      } catch (err) {
        if (err && err.name === 'NotFoundError') {
          console.info(`${TAG} 포트 선택이 취소되었습니다.`);
        } else if (err && err.name === 'SecurityError') {
          console.error(
            `${TAG} open()은 사용자 동작(mousePressed, keyPressed, 버튼 클릭 등) 안에서 호출해야 합니다. ` +
              `페이지를 열자마자 연결하려면 autoConnect()를 사용하세요.`
          );
        } else {
          console.error(TAG, err);
        }
        this._emit('error', err);
        return false;
      }
      if (epoch !== this._epoch) return false;
      return this._openPort(port);
    }

    /**
     * Reconnect to a port the user already allowed before, without a chooser.
     * Safe to call in setup(). Resolves to true if a port was opened.
     */
    async autoConnect(arg) {
      if (!isSupported()) {
        warnUnsupported();
        return false;
      }
      if (typeof arg === 'number') this.options.baudRate = arg;
      else if (arg && typeof arg === 'object') Object.assign(this.options, arg);
      if (this.state === 'open' || this.state === 'opening') return this.state === 'open';

      if (this._busyWarning()) return false;
      const epoch = this._epoch;
      const ports = await navigator.serial.getPorts();
      if (epoch !== this._epoch) return false;
      const filters = this._resolveFilters();
      const candidates = ports.filter((p) => !p.readable && matchesFilters(p, filters));
      for (const port of candidates) {
        if (epoch !== this._epoch) return false;
        if (await this._openPort(port)) return true;
      }
      return false;
    }

    async close() {
      this._epoch++; // Also cancels an outstanding port chooser/open operation.
      this._lostPortInfo = null;
      if (this._closeDone) return this._closeDone;
      if (this.state === 'closed' && !this._openingDone) return true;
      this.state = 'closing';
      this._closing = true;
      const drainTimeout = Math.max(0, this._writesAllowedAt - Date.now()) + 1000;
      this._closeDone = (async () => {
        let drainTimer;
        if (this._out.length && !this._pumpDone) this._startPump();
        if (this._pumpDone) {
          await Promise.race([
            this._pumpDone,
            new Promise(resolve => { drainTimer = setTimeout(resolve, drainTimeout); }),
          ]);
          clearTimeout(drainTimer);
        }
        this._failPendingWrites();
        const cleanup = (async () => {
          await this._abortWriter();
          if (this._reader) {
            try { await this._reader.cancel(); } catch (e) { /* ignore */ }
          }
          if (this._readLoopDone) await this._readLoopDone;
          if (this._openingDone) await this._openingDone;
          await this._closePortQuietly();
          this._closing = false;
          this._setClosed();
          this._closeDone = null;
          return true;
        })();
        let timer;
        const result = await Promise.race([
          cleanup,
          new Promise(resolve => { timer = setTimeout(() => resolve(false), 500); }),
        ]);
        clearTimeout(timer);
        if (!result) {
          const error = new Error('Port cleanup timed out; state remains closing until cleanup completes.');
          error.name = 'TimeoutError';
          this._emit('error', error);
        }
        return result;
      })();
      return this._closeDone;
    }

    isOpen() {
      return this.state === 'open';
    }

    // ------------------------------------------------------------ receiving

    /**
     * Use the newest complete line from Arduino for readDatas().
     * Older lines that arrived since the last call are skipped, so the values
     * never lag behind even when draw() runs slower than Arduino sends.
     * Returns how many values that line has (0 before the first line).
     */
    updateDatas() {
      this._everUpdated = true;
      if (this._newestLine !== null) {
        this._values = decodeData(this._newestLine);
        this._newestLine = null;
      }
      return this._values.length;
    }

    /** Value at a 1-based position of the line chosen by updateDatas(), as text. '' if missing. */
    readDatas(position) {
      if (!Number.isInteger(position) || position < 1) {
        this._warnOnce(
          `readDatas(${position === undefined ? '' : String(position)})`,
          `readDatas()에는 1부터 시작하는 순번을 넣으세요. 예: serial.readDatas(1)은 첫 번째 값입니다.`
        );
        return '';
      }
      if (!this._everUpdated && this._lineCount > 0) {
        this._warnOnce('update-first', 'Arduino에서 값이 오고 있습니다. draw()에서 serial.updateDatas()를 먼저 호출하세요.');
      }
      const value = this._values[position - 1];
      return value === undefined ? '' : value;
    }

    // ------------------------------------------------------------ sending

    /**
     * Send values as one line: sendData(mouseX, mouseY) -> "120,45\n".
     * Numbers, text and true/false (sent as 1/0) are allowed.
     * Returns Promise<boolean>; you don't have to await it. Sends nothing while disconnected.
     */
    sendData(...values) {
      if (values.length === 1 && Array.isArray(values[0])) values = values[0];
      if (!values.length) throw new TypeError(`${TAG} sendData()에 보낼 값을 넣으세요. 예: serial.sendData(mouseX)`);
      return this._enqueue(this._encoder.encode(encodeData(values)));
    }

    // ------------------------------------------------------------ events

    /**
     * Events: 'connect', 'disconnect', 'line' (raw text of every line), 'error'.
     *   serial.on('connect', sendState);     // resend state after the board restarts
     *   serial.on('line', console.log);      // see exactly what Arduino sends
     */
    on(event, callback) {
      (this._listeners[event] || (this._listeners[event] = [])).push(callback);
      return this;
    }

    off(event, callback) {
      const list = this._listeners[event];
      if (!list) return this;
      if (!callback) delete this._listeners[event];
      else this._listeners[event] = list.filter((f) => f !== callback);
      return this;
    }

    /** Remove listeners and close. Used when the sketch is removed. */
    async dispose() {
      await this.close();
      if (isSupported()) {
        navigator.serial.removeEventListener('connect', this._onUsbConnect);
        navigator.serial.removeEventListener('disconnect', this._onUsbDisconnect);
      }
      this._listeners = {};
      allSerials.delete(this);
    }

    // ------------------------------------------------------------ internals

    _resetReceive() {
      this._decoder = new TextDecoder('utf-8');
      this._partial = '';
      this._skipPartial = false; // the partial line is the tail of a too-long line
      this._newestLine = null; // newest complete line not yet picked by updateDatas()
      this._values = [];
      this._lineCount = 0;
      this._garbledLines = 0;
    }

    _onBytes(bytes) {
      this._partial += this._decoder.decode(bytes, { stream: true });
      const parts = this._partial.split('\n');
      this._partial = parts.pop();
      for (let line of parts) {
        if (this._skipPartial) {
          this._skipPartial = false;
          continue;
        }
        if (line.endsWith('\r')) line = line.slice(0, -1);
        this._acceptLine(line);
      }
      if (this._partial.length > this.options.maxLineLength) {
        this._partial = '';
        this._skipPartial = true;
        this._lineTooLong();
      }
    }

    _acceptLine(line) {
      if (line.length > this.options.maxLineLength) {
        this._lineTooLong();
        return;
      }
      if (line.includes('\uFFFD') && ++this._garbledLines === GARBLED_LINES_BEFORE_HINT) {
        this._report(
          `받은 글자가 깨져 있습니다. p5의 createSerial(${this.options.baudRate})과 ` +
            `Arduino의 Serial.begin(${this.options.baudRate})이 같은 속도인지 확인하세요.`
        );
      }
      this._newestLine = line;
      this._lineCount++;
      this._emit('line', line);
    }

    _lineTooLong() {
      this._report(
        `${this.options.maxLineLength}글자보다 긴 줄을 건너뛰었습니다. ` +
          'Arduino에서 값마다 sendData()로 줄을 끝내는지, 양쪽 통신 속도가 같은지 확인하세요.'
      );
    }

    // An 'error' event; without an 'error' listener it is shown once in the console.
    _report(message) {
      const error = new Error(message);
      if (this._listeners.error && this._listeners.error.length) this._emit('error', error);
      else this._warnOnce(message, message);
    }

    _warnOnce(key, message) {
      if (this._warnedOnce.has(key)) return;
      this._warnedOnce.add(key);
      console.warn(`${TAG} ${message}`);
    }

    _resolveFilters() {
      const f = this.options.filters;
      if (!f) return null;
      if (f === 'arduino') return ARDUINO_FILTERS;
      return Array.isArray(f) ? f : [f];
    }

    _emit(event, arg) {
      const list = this._listeners[event];
      if (!list) return;
      for (const cb of list.slice()) {
        try {
          cb(arg);
        } catch (err) {
          console.error(`${TAG} '${event}' 콜백에서 오류:`, err);
        }
      }
    }

    // True (with a console message) while a close or another open is in progress.
    _busyWarning() {
      if (this._closing) {
        console.warn(`${TAG} 연결을 끊는 중입니다. 잠시 후 다시 시도하세요.`);
        return true;
      }
      if (this._openingDone) {
        console.warn(`${TAG} 이미 연결하는 중입니다.`);
        return true;
      }
      return false;
    }

    async _openPort(port) {
      if (this._closing || this._openingDone) return false;
      const epoch = this._epoch;
      this._openingDone = this._doOpenPort(port, epoch);
      try { return await this._openingDone; }
      finally { this._openingDone = null; }
    }

    async _doOpenPort(port, epoch) {
      if (port.readable) {
        console.error(`${TAG} 이 포트는 이미 사용 중입니다. 다른 탭이나 Arduino IDE 시리얼 모니터를 닫아주세요.`);
        return false;
      }
      this.state = 'opening';
      const o = this.options;
      try {
        await port.open({
          baudRate: o.baudRate,
          dataBits: o.dataBits,
          stopBits: o.stopBits,
          parity: o.parity,
          flowControl: o.flowControl,
          bufferSize: o.bufferSize,
        });
      } catch (err) {
        if (epoch === this._epoch) this.state = 'closed';
        if (err && err.name === 'InvalidStateError') {
          console.error(`${TAG} 포트가 이미 열려 있습니다. 다른 탭/프로그램(Arduino IDE 시리얼 모니터 등)을 닫아주세요.`);
        } else if (err && err.name === 'NetworkError') {
          console.error(`${TAG} 포트를 열 수 없습니다. 다른 프로그램이 사용 중이거나 보드가 분리되었습니다.`);
        } else {
          console.error(`${TAG} 포트 열기 실패:`, err);
        }
        this._emit('error', err);
        return false;
      }

      if (epoch !== this._epoch || this._closing) {
        try { await port.close(); } catch (e) { /* ignore */ }
        return false;
      }
      this.port = port;
      this.state = 'open';
      this._lostPortInfo = null;
      this._resetReceive();
      this._writesAllowedAt = Date.now() + (o.bootDelay || 0);
      this._readLoopDone = this._readLoop();
      this._connected = true;
      this._emit('connect', port.getInfo ? port.getInfo() : {});
      return true;
    }

    // NOTE: the read and write loops below are written as callback chains
    // instead of for/while on purpose. The p5.js Web Editor adds "loop
    // protection" to every script and stops any for/while loop that runs
    // longer than 100 ms ("Infinite loop detected"), and a serial read loop
    // runs for as long as the port is open.
    _readLoop() {
      const port = this.port;
      return new Promise((resolveLoop) => {
        const finish = async () => {
          if (!this._closing && this.port === port) {
            // The stream ended without close(): the board was unplugged.
            this._lostPortInfo = port.getInfo ? port.getInfo() : {};
            this._failPendingWrites();
            await this._abortWriter();
            await this._closePortQuietly();
            this._setClosed();
            console.warn(
              `${TAG} 보드 연결이 끊어졌습니다.` +
                (this.options.autoReconnect ? ' 다시 꽂으면 자동으로 재연결합니다.' : '')
            );
          }
          resolveLoop();
        };

        const startReader = () => {
          const stream = port.readable;
          if (!stream || this._closing) return finish();
          let reader;
          try {
            reader = stream.getReader();
          } catch (err) {
            return finish();
          }
          this._reader = reader;
          const release = () => {
            try {
              reader.releaseLock();
            } catch (e) {
              /* ignore */
            }
            this._reader = null;
          };

          const readNext = () => {
            reader.read().then(
              ({ value, done }) => {
                if (done) {
                  release();
                  return finish();
                }
                try {
                  if (value && value.length) this._onBytes(value);
                } catch (err) {
                  console.error(TAG, err);
                }
                readNext();
              },
              (err) => {
                if (!this._closing) {
                  if (err && RECOVERABLE_ERRORS.includes(err.name)) {
                    console.warn(`${TAG} 수신 오류(${err.name}) — 계속 읽습니다. 보드레이트가 맞는지 확인하세요.`);
                  }
                  this._emit('error', err);
                }
                release();
                if (!this._closing && RECOVERABLE_ERRORS.includes(err?.name) &&
                    port.readable && port.readable !== stream) {
                  startReader();
                } else {
                  finish();
                }
              }
            );
          };
          readNext();
        };

        startReader();
      });
    }

    async _closePortQuietly() {
      const port = this.port;
      if (!port) return;
      try {
        await port.close();
      } catch (e) {
        /* already closed / lost */
      }
    }

    _setClosed() {
      const wasConnected = this._connected; // 'disconnect' only follows a 'connect'
      this._connected = false;
      this.state = 'closed';
      this._reader = null;
      this._readLoopDone = null;
      if (wasConnected) this._emit('disconnect');
    }

    _handleUsbDisconnect(e) {
      // Reader loop handles cleanup; this just makes it faster on some OSes.
      if (this.port && e.target === this.port && this.state === 'open') {
        if (this._reader) this._reader.cancel().catch(() => {});
      }
    }

    async _handleUsbConnect(e) {
      if (!this.options.autoReconnect || !this._lostPortInfo || this.state !== 'closed') return;
      const port = e.target;
      const info = port.getInfo ? port.getInfo() : {};
      const lost = this._lostPortInfo;
      const same =
        port === this.port ||
        (lost.usbVendorId !== undefined &&
          info.usbVendorId === lost.usbVendorId &&
          info.usbProductId === lost.usbProductId);
      if (!same) return;
      await sleep(300); // let the OS finish setting up the device
      if (this.state === 'closed' && this._lostPortInfo) await this._openPort(port);
    }

    _enqueue(bytes) {
      if (this.state !== 'open') return Promise.resolve(false);
      if (this._outBytes + bytes.length > this.options.maxWriteQueue) {
        if (!this._warnedFull) {
          console.warn(
            `${TAG} 전송 대기열이 가득 차 데이터를 버렸습니다. draw()마다 보내고 있다면 값이 바뀔 때만 보내거나 보드레이트를 높이세요.`
          );
          this._warnedFull = true;
        }
        return Promise.resolve(false);
      }
      this._warnedFull = false;
      return new Promise((resolve) => {
        this._out.push({ bytes, resolve });
        this._outBytes += bytes.length;
        if (!this._pumpDone) this._startPump();
      });
    }

    _startPump() {
      this._pumpDone = this._pump().finally(() => {
        this._pumpDone = null;
        // A write's promise can resolve before this finalizer runs.
        // Restart for writes queued by an awaiting caller in that interval.
        if (this._out.length && (this.state === 'open' || this.state === 'closing')) {
          return this._startPump();
        }
      });
      return this._pumpDone;
    }

    async _pump() {
      const wait = this._writesAllowedAt - Date.now();
      if (wait > 0) await sleep(wait); // Arduino is still rebooting
      const port = this.port;
      if (!port || !port.writable || (this.state !== 'open' && this.state !== 'closing')) {
        this._failPendingWrites();
        return;
      }
      let writer;
      try {
        writer = port.writable.getWriter();
        this._writer = writer;
      } catch (err) {
        this._emit('error', err);
        this._failPendingWrites();
        return;
      }
      try {
        await new Promise((done) => {
          const writeNext = () => {
            if (!this._out.length) return done();
            const item = this._out.shift();
            this._activeWrite = item;
            this._outBytes -= item.bytes.length;
            writer.write(item.bytes).then(
              () => {
                this._activeWrite = null;
                item.resolve(true);
                writeNext();
              },
              (err) => {
                this._activeWrite = null;
                item.resolve(false);
                this._emit('error', err);
                this._failPendingWrites();
                done();
              }
            );
          };
          writeNext();
        });
      } finally {
        this._writer = null;
        try {
          writer.releaseLock();
        } catch (e) {
          /* ignore */
        }
      }
    }

    async _abortWriter() {
      const w = this._writer;
      if (!w) return;
      try {
        await w.abort();
      } catch (e) {
        /* ignore */
      }
      if (this._pumpDone) await Promise.race([this._pumpDone, sleep(200)]);
    }

    _failPendingWrites() {
      if (this._activeWrite) this._activeWrite.resolve(false);
      const items = this._out;
      this._out = [];
      this._outBytes = 0;
      for (const item of items) item.resolve(false);
    }
  }

  // Calling an old or misspelled name explains which function to use instead.
  for (const [name, replacement] of Object.entries(MOVED_METHODS)) {
    Serial.prototype[name] = function () {
      throw new TypeError(`${TAG} serial.${name}()는 없습니다. ${replacement}을(를) 사용하세요.`);
    };
  }

  function matchesFilters(port, filters) {
    if (!filters) return true;
    const info = port.getInfo ? port.getInfo() : {};
    return filters.some(
      (f) =>
        (f.usbVendorId === undefined || f.usbVendorId === info.usbVendorId) &&
        (f.usbProductId === undefined || f.usbProductId === info.usbProductId)
    );
  }

  // ---------------------------------------------------------------------------
  // p5 integration
  // ---------------------------------------------------------------------------

  /** Add a connect/disconnect button. Works with or without p5's DOM functions. */
  function createSerialButton(p, serial, opts = {}) {
    if (typeof opts === 'string') opts = { label: opts };
    const labels = {
      connect: opts.label || '아두이노 연결',
      disconnect: opts.disconnectLabel || '연결 끊기',
    };
    const openArgs = opts.baudRate ? { baudRate: opts.baudRate } : undefined;

    let el, dom;
    if (p && typeof p.createButton === 'function') {
      el = p.createButton(labels.connect);
      dom = el.elt;
    } else {
      dom = document.createElement('button');
      dom.textContent = labels.connect;
      document.body.appendChild(dom);
      el = dom;
    }
    const refresh = () => {
      dom.textContent = serial.isOpen() ? labels.disconnect : labels.connect;
    };
    dom.addEventListener('click', () => {
      if (serial.isOpen()) serial.close();
      else serial.open(openArgs);
    });
    serial.on('connect', refresh).on('disconnect', refresh);
    refresh();
    if (!isSupported()) {
      dom.disabled = true;
      dom.textContent = 'Web Serial 미지원 브라우저';
    }
    return el;
  }

  function addon(p5, fn, lifecycles) {
    p5.Serial = Serial;
    p5.Serial.VERSION = VERSION;
    p5.Serial.ARDUINO_FILTERS = ARDUINO_FILTERS;

    /** const serial = createSerial();  or  createSerial(115200) */
    fn.createSerial = function (options) {
      if (typeof options === 'number') options = { baudRate: options };
      const s = new Serial(options);
      (this._serials || (this._serials = [])).push(s);
      return s;
    };

    fn.createSerialButton = function (serial, opts) {
      return createSerialButton(this, serial, opts);
    };

    fn.serialSupported = function () {
      return isSupported();
    };

    const cleanup = function () {
      const list = this._serials || [];
      this._serials = [];
      return Promise.all(list.map((s) => s.dispose()));
    };

    if (lifecycles) {
      lifecycles.remove = cleanup; // p5 2.x
    } else if (typeof fn.registerMethod === 'function') {
      fn.registerMethod('remove', cleanup); // p5 1.x
    }
  }

  // Release ports when the page goes away (lets another tab open them quickly).
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      for (const s of allSerials) s.close();
    });
  }

  const p5ref = root.p5;
  if (p5ref && typeof p5ref.registerAddon === 'function') {
    p5ref.registerAddon(addon); // p5.js 2.x
  } else if (p5ref && p5ref.prototype) {
    addon(p5ref, p5ref.prototype, null); // p5.js 1.x
  } else if (typeof module !== 'object') {
    console.warn(`${TAG} p5.js를 찾을 수 없습니다. p5.js 다음에 p5.serial2.js를 로드하세요. (Serial 클래스는 window.P5Serial2로 사용 가능)`);
  }

  const api = { Serial, ARDUINO_FILTERS, addon, createSerialButton, isSupported, encodeData, decodeData, VERSION };
  root.P5Serial2 = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
