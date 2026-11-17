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
