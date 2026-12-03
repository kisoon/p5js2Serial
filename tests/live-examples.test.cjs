const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Serial } = require('../lib/p5.serial2.js');

function loadExample(name) {
  const serial = new Serial();
  const writes = [];
  serial.sendData = (...fields) => writes.push(fields);
  const noop = () => {};
  const sketch = vm.createContext({
    createCanvas: () => ({ mousePressed: noop }), createSerial: () => serial,
    createSerialButton: noop, width: 400, height: 300, CENTER: 0,
    mouseX: 200, mouseY: 30, key: 'a', background: noop, fill: noop,
    textSize: noop, textAlign: noop, text: noop, map: noop, noStroke: noop,
    circle: noop, rect: noop,
  });
  const file = path.join(__dirname, '..', 'examples', name, 'sketch.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), sketch, { filename: file });
  sketch.setup();
  return { serial, sketch, writes };
}

for (const [name, field] of [
  ['01_read_sensor', 'value'], ['02_multi_values', 'pot1'],
  ['04_two_way', 'pot'], ['05_easy_sensor', 'num'], ['06_easy_two_way', 'sensor'],
]) {
  test(name + ' displays the latest complete sample after draw pauses', () => {
    const { serial, sketch } = loadExample(name);
    const feed = text => serial._onBytes(new TextEncoder().encode(text));
    feed('10,a,0\n20,b,1\n30,');
    sketch.draw();
    assert.equal(vm.runInContext(field, sketch), 20);
    feed('c,0\r\n');
    sketch.draw();
    assert.equal(vm.runInContext(field, sketch), 30);
    if (name === '05_easy_sensor') {
      assert.equal(vm.runInContext('count', sketch), 3);
      serial.clear();
      serial._emit('connect');
      sketch.draw();
      assert.equal(vm.runInContext('count', sketch), 0);
    }
  });
}

test('04 resends the selected LED state as a numeric command on reconnect', () => {
  const { serial, sketch, writes } = loadExample('04_two_way');
  serial.state = 'open';
  serial._emit('connect');
  sketch.toggleLed();
  serial._emit('disconnect');
  serial._emit('connect');
  assert.deepEqual(writes, [[0], [1], [1]]);
});

test('06 resends the current coordinates and key on reconnect', () => {
  const { serial, sketch, writes } = loadExample('06_easy_two_way');
  serial._emit('connect');
  sketch.sendMouse();
  sketch.keyPressed();
  serial._emit('disconnect');
  serial._emit('connect');
  assert.deepEqual(writes, [[0, 0, ''], [200, 30, ''], [200, 30, 'a'], [200, 30, 'a']]);
});
