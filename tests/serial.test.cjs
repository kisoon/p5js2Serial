const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Serial, createSerialButton } = require('../lib/p5.serial2.js');

function fixture(options = {}, sink = {}) {
  const sent = [];
  const writable = new WritableStream({
    write(bytes) {
      sent.push(new TextDecoder().decode(bytes));
      return sink.write?.(bytes);
    }
  });
  const serial = new Serial({ bootDelay: 0, ...options });
  serial.port = { writable, close: async () => {} };
  serial.state = 'open';
  serial._writesAllowedAt = Date.now() + serial.options.bootDelay;
  return { serial, sent };
}

test('sendData before connecting sends nothing and stays quiet', async () => {
  const serial = new Serial();
  const original = console.warn;
  let warned = 0;
  console.warn = () => warned++;
  try {
    assert.equal(await serial.sendData(1), false);
  } finally {
    console.warn = original;
  }
  assert.equal(warned, 0);
});

test('awaited consecutive writes complete without another enqueue', { timeout: 2000 }, async () => {
  const { serial, sent } = fixture();
  for (let i = 0; i < 100; i++) assert.equal(await serial.sendData(i), true);
  await serial.close();
  assert.deepEqual(sent, Array.from({ length: 100 }, (_, i) => `${i}\n`));
});

test('close drains accepted writes after boot delay and rejects new writes', async () => {
  const { serial, sent } = fixture({ bootDelay: 40 });
  const pending = [serial.sendData('one'), serial.sendData('two')];
  const closing = serial.close();
  assert.equal(await serial.sendData('late'), false);
  await closing;
  assert.deepEqual(await Promise.all(pending), [true, true]);
  assert.deepEqual(sent, ['one\n', 'two\n']);
  assert.equal(serial.state, 'closed');
});

test('close drains a write enqueued at the pump completion boundary', async () => {
  const { serial, sent } = fixture();
  await serial.sendData('one');
  const second = serial.sendData('two');
  await serial.close();
  assert.equal(await second, true);
  assert.deepEqual(sent, ['one\n', 'two\n']);
});

test('write failure resolves accepted promises as false', async () => {
  const { serial } = fixture({}, { write: () => Promise.reject(new Error('device lost')) });
  const pending = [serial.sendData('one'), serial.sendData('two')];
  assert.deepEqual(await Promise.all(pending), [false, false]);
  await serial.close();
});

test('close cancels queued data after the drain deadline', { timeout: 4000 }, async () => {
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  const { serial, sent } = fixture({}, { write: () => blocked });
  const first = serial.sendData('one');
  const second = serial.sendData('two');
  // A slow sink remains busy past the 1s drain deadline, then settles.
  const timer = setTimeout(release, 1150);
  await serial.close();
  clearTimeout(timer);
  assert.equal(await second, false);
  await first;
  assert.deepEqual(sent, ['one\n']);
  assert.equal(serial.state, 'closed');
});

test('queue overflow reports false while accepted data keeps its order', async () => {
  const { serial, sent } = fixture({ maxWriteQueue: 4, bootDelay: 20 });
  const first = serial.sendData('abc');
  const original = console.warn;
  console.warn = () => {};
  try {
    assert.equal(await serial.sendData('extra'), false);
  } finally {
    console.warn = original;
  }
  assert.equal(await first, true);
  await serial.close();
  assert.deepEqual(sent, ['abc\n']);
});

test('stalled write cannot keep close pending; late cleanup safely finishes', { timeout: 4000 }, async () => {
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  const { serial } = fixture({}, { write: () => blocked });
  const errors = [];
  serial.on('error', e => errors.push(e.name));
  const writing = serial.sendData('blocked');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(await serial.close(), false);
  assert.equal(await writing, false);
  assert.equal(serial.state, 'closing');
  assert.deepEqual(errors, ['TimeoutError']);
  assert.equal(await serial._openPort({}), false);
  release();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(serial.state, 'closed');
});

test('close cancels pending open and closes the late port without connect', { timeout: 2000 }, async () => {
  const serial = new Serial({ bootDelay: 0 });
  let finishOpen;
  let closed = 0;
  let connected = 0;
  serial.on('connect', () => connected++);
  const port = {
    readable: null,
    open: () => new Promise(resolve => { finishOpen = resolve; }),
    close: async () => { closed++; }
  };
  const opening = serial._openPort(port);
  const closing = serial.close();
  finishOpen();
  assert.equal(await opening, false);
  assert.equal(await closing, true);
  assert.equal(serial.state, 'closed');
  assert.equal(closed, 1);
  assert.equal(connected, 0);
});

test('pending port open also has bounded close wait', { timeout: 2000 }, async () => {
  const serial = new Serial();
  let finishOpen;
  let closed = 0;
  const opening = serial._openPort({
    readable: null,
    open: () => new Promise(resolve => { finishOpen = resolve; }),
    close: async () => { closed++; }
  });
  assert.equal(await serial.close(), false);
  assert.equal(serial.state, 'closing');
  finishOpen();
  assert.equal(await opening, false);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(serial.state, 'closed');
  assert.equal(closed, 1);
});

test('reconnecting clears old values and fires connect again', async () => {
  const serial = new Serial({ bootDelay: 0 });
  let connects = 0;
  serial.on('connect', () => connects++);
  let controller;
  const port = {
    open() { this.readable = new ReadableStream({ start(c) { controller = c; } }); },
    async close() { this.readable = null; }
  };
  assert.equal(await serial._openPort(port), true);
  controller.enqueue(new TextEncoder().encode('42\n'));
  await new Promise(resolve => setTimeout(resolve, 10));
  serial.updateDatas();
  assert.equal(serial.readDatas(1), '42');
  assert.equal(await serial.close(), true);
  assert.equal(await serial._openPort(port), true);
  assert.equal(connects, 2);
  assert.equal(serial.updateDatas(), 0);
  assert.equal(serial.readDatas(1), '');
  assert.equal(await serial.close(), true);
});

test('unsupported Web Serial keeps its explanation on the disabled button', () => {
  const button = { elt: { addEventListener() {} } };
  createSerialButton({ createButton: () => button }, new Serial());
  assert.equal(button.elt.disabled, true);
  assert.equal(button.elt.textContent, 'Web Serial 미지원 브라우저');
});

test('a fatal reader error ends the connection without reacquiring the broken stream', async () => {
  const serial = new Serial({ bootDelay: 0 });
  let errors = 0;
  let disconnects = 0;
  serial.on('error', () => errors++);
  serial.on('disconnect', () => disconnects++);
  let controller;
  const port = {
    open() { this.readable = new ReadableStream({ start(c) { controller = c; } }); },
    async close() { this.readable = null; }
  };
  assert.equal(await serial._openPort(port), true);
  const finished = serial._readLoopDone;
  controller.error(new Error('device lost'));
  const original = console.warn;
  console.warn = () => {};
  try {
    await finished;
  } finally {
    console.warn = original;
  }
  assert.equal(serial.isOpen(), false);
  assert.equal(errors, 1);
  assert.equal(disconnects, 1);
});

test('a recoverable USB read error switches to the replacement stream', async () => {
  const serial = new Serial({ bootDelay: 0 });
  serial.on('error', () => {});
  let controller;
  const port = {
    open() { this.readable = new ReadableStream({ start(c) { controller = c; } }); },
    async close() { this.readable = null; }
  };
  await serial._openPort(port);
  let replacement;
  port.readable = new ReadableStream({ start(c) { replacement = c; } });
  const original = console.warn;
  console.warn = () => {};
  controller.error(new DOMException('frame', 'FramingError'));
  const line = new Promise(resolve => serial.on('line', resolve));
  replacement.enqueue(new TextEncoder().encode('123\n'));
  try {
    assert.equal(await line, '123');
  } finally {
    console.warn = original;
  }
  assert.equal(serial.updateDatas(), 1);
  assert.equal(serial.readDatas(1), '123');
  assert.equal(await serial.close(), true);
});
