const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Serial, encodeData, decodeData } = require('../lib/p5.serial2.js');

const feed = (s, text) => s._onBytes(new TextEncoder().encode(text));

// Collects console.warn output while fn runs.
function warnings(fn) {
  const seen = [];
  const original = console.warn;
  console.warn = (...args) => seen.push(args.join(' '));
  try { fn(); } finally { console.warn = original; }
  return seen;
}

test('sendData format: commas, backslashes, line breaks, booleans and decimals', () => {
  assert.equal(encodeData([0, '한글,\\끝\n다음\r', true, false, '']), '0,한글\\,\\\\끝\\n다음\\r,1,0,\n');
  assert.equal(encodeData([0.1 + 0.2, -12.5]), '0.3,-12.5\n');
  for (const value of [NaN, Infinity, null, undefined, {}, [1]]) assert.throws(() => encodeData([value]), TypeError);
  assert.equal(encodeData(['a\0b']), 'ab\n');
});

test('decoding never fails and keeps unknown escapes as written', () => {
  assert.deepEqual(decodeData('007,A,조도\\, 센서'), ['007', 'A', '조도, 센서']);
  assert.deepEqual(decodeData('C:\\temp\\'), ['C:\\temp\\']);
  assert.deepEqual(decodeData('a\\\\,b\\n'), ['a\\', 'b\n']);
  assert.deepEqual(decodeData(''), ['']);
  assert.deepEqual(decodeData(','), ['', '']);
  const values = [0, '한글,\\끝\n다음\r', '', 'x'];
  assert.deepEqual(decodeData(encodeData(values).slice(0, -1)), values.map(String));
});

test('updateDatas picks the newest line so values never lag behind', () => {
  const s = new Serial();
  assert.equal(s.updateDatas(), 0);
  assert.equal(s.readDatas(1), '');
  for (let i = 0; i < 500; i++) feed(s, `${i},${i * 2}\n`);
  feed(s, '999,'); // incomplete line is not used yet
  assert.equal(s.updateDatas(), 2);
  assert.equal(s.readDatas(1), '499');
  assert.equal(s.readDatas(2), '998');
  assert.equal(s.updateDatas(), 2); // nothing new: keep the last values
  assert.equal(s.readDatas(1), '499');
  feed(s, '7\r\n');
  assert.equal(s.updateDatas(), 2);
  assert.deepEqual([s.readDatas(1), s.readDatas(2)], ['999', '7']);
  feed(s, '1\n');
  assert.equal(s.updateDatas(), 1); // fewer values: missing positions become ''
  assert.deepEqual([s.readDatas(1), s.readDatas(2), s.readDatas(3)], ['1', '', '']);
});

test('UTF-8 characters and CRLF may be split between incoming chunks', () => {
  const s = new Serial();
  const bytes = new TextEncoder().encode('한글,가\r\n');
  for (const byte of bytes) s._onBytes(Uint8Array.of(byte));
  assert.equal(s.updateDatas(), 2);
  assert.deepEqual([s.readDatas(1), s.readDatas(2)], ['한글', '가']);
});

test("every line still reaches serial.on('line')", () => {
  const s = new Serial();
  const lines = [];
  s.on('line', (line) => lines.push(line));
  feed(s, 'a\nb\\,c\r\n\n');
  assert.deepEqual(lines, ['a', 'b\\,c', '']);
});

test('readDatas explains 0, missing or text positions once', () => {
  const s = new Serial();
  feed(s, '5\n');
  s.updateDatas();
  const seen = warnings(() => {
    assert.equal(s.readDatas(0), '');
    assert.equal(s.readDatas(0), '');
    assert.equal(s.readDatas(), '');
    assert.equal(s.readDatas('1'), '');
    assert.equal(s.readDatas(1.5), '');
    assert.equal(s.readDatas(1), '5');
  });
  assert.equal(seen.length, 4);
  assert.match(seen[0], /1부터 시작/);
});

test('reading before updateDatas() explains what is missing', () => {
  const s = new Serial();
  assert.deepEqual(warnings(() => s.readDatas(1)), []); // nothing received yet
  feed(s, '5\n');
  const seen = warnings(() => { s.readDatas(1); s.readDatas(1); });
  assert.equal(seen.length, 1);
  assert.match(seen[0], /updateDatas\(\)/);
});

test('old or misspelled method names explain the replacement', () => {
  const s = new Serial();
  for (const [name, hint] of [['readData', /readDatas\(순번\)/], ['updateData', /updateDatas/],
    ['sendDatas', /sendData/], ['lastLine', /updateDatas/], ['println', /sendData/]]) {
    assert.throws(() => s[name](1), (err) => err instanceof TypeError && hint.test(err.message));
  }
  assert.throws(() => s.sendData(), /보낼 값을 넣으세요/);
});

test('a line that is too long is skipped, then reception continues', () => {
  const s = new Serial({ maxLineLength: 8 });
  const errors = [];
  s.on('error', (e) => errors.push(e.message));
  feed(s, '1\n');
  feed(s, '123456789'); // no newline yet, already too long
  feed(s, '0123\n2\n');
  feed(s, 'abcdefghij\n');
  assert.equal(s.updateDatas(), 1);
  assert.equal(s.readDatas(1), '2');
  assert.equal(errors.length, 2);
  assert.match(errors[0], /긴 줄/);
});

test('problems are shown in the console once when nobody listens for errors', () => {
  const s = new Serial({ maxLineLength: 4 });
  const seen = warnings(() => feed(s, 'abcdef\nabcdef\n'));
  assert.equal(seen.length, 1);
  assert.match(seen[0], /긴 줄/);
});

test('repeated garbled text suggests checking the baud rate', () => {
  const s = new Serial({ baudRate: 9600 });
  const errors = [];
  s.on('error', (e) => errors.push(e.message));
  s._onBytes(Uint8Array.of(0xff, 10)); // one stray byte is normal right after connecting
  feed(s, '512\n');
  assert.equal(errors.length, 0);
  s._onBytes(Uint8Array.of(0xfe, 0x41, 10, 0xff, 10));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Serial\.begin\(9600\)/);
});
