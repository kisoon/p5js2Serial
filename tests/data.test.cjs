const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Serial } = require('../lib/p5.serial2.js');
const feed = (s, value) => s._onBytes(new TextEncoder().encode(value));
test('one field returns a scalar; no line returns null', () => {
  const s = new Serial();
  assert.equal(s.readData(), null);
  feed(s, '0\n-12.5\n');
  assert.equal(s.readData(1, 'number'), 0);
  assert.equal(s.readData(), -12.5);
});
test('multiple, mixed, boolean and empty string fields', () => {
  const s = new Serial();
  feed(s, '12,34\n128,a,true\n,\nfalse\n');
  assert.deepEqual(s.readData(2), [12, 34]);
  assert.deepEqual(s.readData(3, ['number', 'string', 'boolean']), [128, 'a', true]);
  assert.deepEqual(s.readData(2, 'string'), ['', '']);
  assert.equal(s.readData(1, 'boolean'), false);
});
test('sendData round trips Unicode, commas, backslashes and newlines', async () => {
  const sender = new Serial({ bootDelay: 0 });
  const receiver = new Serial();
  sender.state = 'open';
  sender.port = { writable: new WritableStream({ write: bytes => receiver._onBytes(bytes) }), close: async () => {} };
  const values = [0, '한글,\\끝\n다음\r', true, ''];
  assert.equal(await sender.sendData(values), true);
  assert.deepEqual(receiver.readData(4, ['number', 'string', 'boolean', 'string']), values);
  await sender.close();
});
test('bad packets are consumed and reported, not converted to zero', () => {
  const s = new Serial(); let errors = 0;
  s.on('error', () => errors++);
  feed(s, 'abc\n\n1,2\nhello\\q\n1e999\n0x12\n2\n');
  for (let i = 0; i < 6; i++) assert.equal(s.readData(), null);
  assert.equal(errors, 6);
  assert.equal(s.readData(), 2);
});
test('validates configuration before consuming a packet and validates writes', () => {
  const s = new Serial(); feed(s, '1\n');
  assert.throws(() => s.readData(0), TypeError);
  assert.throws(() => s.readData(2, ['number']), TypeError);
  assert.throws(() => s.readData(1, 'int'), TypeError);
  assert.equal(s.readData(), 1);
  for (const value of [NaN, Infinity, null, {}, '\0']) assert.throws(() => s.sendData(value), TypeError);
  assert.throws(() => s.sendData(), TypeError);
});

test('readDatas detects each packet size and preserves untyped text', () => {
  const s = new Serial();
  feed(s, '007\n 1 ,\n0,A,한글\\, 이름\r\n\n');
  assert.deepEqual(s.readDatas(), ['007']);
  assert.deepEqual(s.readDatas(), [' 1 ', '']);
  assert.deepEqual(s.readDatas('int', 'char'), [0, 'A', '한글, 이름']);
  assert.deepEqual(s.readDatas(), ['']);
  assert.equal(s.readDatas(), null);
});

test('same positional types accept one, two or three fields across byte chunks', () => {
  const s = new Serial();
  const read = () => s.readDatas('int', 'char', 'string');
  const bytes = new TextEncoder().encode('007\n-2,😀\n+3,가, end \r\n');
  s._onBytes(bytes.slice(0, 1));
  assert.equal(read(), null);
  for (const byte of bytes.slice(1)) s._onBytes(Uint8Array.of(byte));
  assert.deepEqual(read(), [7]);
  assert.deepEqual(read(), [-2, '😀']);
  assert.deepEqual(read(), [3, '가', ' end ']);
});

test('readDatas rejects invalid fields and resumes at the next packet', () => {
  const s = new Serial();
  const errors = [];
  s.on('error', e => errors.push(e));
  feed(s, '12abc\n1.5\n9007199254740992\n4,\n5,ab\n6,\\q\n0,한\n');
  assert.throws(() => s.readDatas('integer'), TypeError);
  for (let i = 0; i < 6; i++) assert.equal(s.readDatas('int', 'char'), null);
  assert.equal(errors.length, 6);
  assert.deepEqual(s.readDatas('int', 'char'), [0, '한']);
});

test('readDatas callback only receives complete valid packets, one per call', () => {
  const s = new Serial();
  const packets = [];
  const receive = (...values) => packets.push(values);
  feed(s, '007,A,조도');
  assert.equal(s.readDatas(receive), null);
  feed(s, '\\, 센서\r\ninvalid\\q\n1,B\n0\n\n');
  assert.deepEqual(s.readDatas(receive), ['007', 'A', '조도, 센서']);
  assert.equal(s.readDatas(receive), null);
  s.readDatas(receive);
  s.readDatas(receive);
  s.readDatas(receive);
  assert.equal(s.readDatas(receive), null);
  assert.deepEqual(packets, [['007', 'A', '조도, 센서'], ['1', 'B'], ['0'], ['']]);
});

test('one-based field reads share one packet until the next update', () => {
  const s = new Serial();
  assert.equal(s.updateDatas(), 0);
  assert.equal(s.readDatas(1), '');
  feed(s, '007,A,조도\\, 센서\r\n0\nbad\\q\n2,');
  assert.equal(s.updateDatas(), 3);
  assert.equal(s.readDatas(3), '조도, 센서');
  assert.equal(s.readDatas(1), '007');
  assert.equal(s.readDatas(2), 'A');
  assert.equal(s.readDatas(2), 'A');
  for (const position of [0, -1, 4, 1.5]) assert.equal(s.readDatas(position), '');
  assert.equal(s.updateDatas(), 1);
  assert.equal(s.readDatas(1), '0');
  assert.equal(s.readDatas(2), '');
  assert.equal(s.updateDatas(), 1); // malformed line
  assert.equal(s.updateDatas(), 1); // partial next line
  feed(s, '\n');
  assert.equal(s.updateDatas(), 2);
  assert.equal(s.readDatas(2), '');
  s.clear();
  assert.equal(s.readDatas(1), '');
});

test('buffer overflow never turns a truncated numeric suffix into a new sample', () => {
  const s = new Serial({ maxBuffer: 6 });
  feed(s, '7\n');
  s.updateDatas();
  feed(s, '12345\n8\n');
  assert.equal(s.updateDatas(), 1);
  assert.equal(s.readDatas(1), '7');
  s.updateDatas();
  assert.equal(s.readDatas(1), '8');
  feed(s, 'x\n11\n22\n'); // Overflow ends exactly at a newline.
  s.updateDatas();
  assert.equal(s.readDatas(1), '11');
  s.updateDatas();
  assert.equal(s.readDatas(1), '22');
  feed(s, '12\0x\n');
  s.updateDatas();
  assert.equal(s.readDatas(1), '22');
});
