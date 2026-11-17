let serial;
let sensor = 0;
let label = '';
let pressedKey = '';
let lastBrightness = -1;
let lastKey = null;
function setup() {
  createCanvas(400, 300);
  serial = createSerial();
  createSerialButton(serial);
  serial.on('connect', () => { lastBrightness = -1; lastKey = null; });
}
function draw() {
  const received = serial.readData(2, ['number', 'string']);
  if (received !== null) [sensor, label] = received;
  background(30);
  fill(255);
  textSize(18);
  text(label + ': ' + sensor, 20, 50);
  text('마우스: LED 밝기 / 키보드 a: 내장 LED', 20, 90);
  text('키: ' + pressedKey, 20, 130);
  const brightness = constrain(int(map(mouseX, 0, width, 0, 255)), 0, 255);
  if (serial.isOpen() && (brightness !== lastBrightness || pressedKey !== lastKey)) {
    // Exactly two fields: number + string (empty string is also a valid field).
    serial.sendData(brightness, pressedKey);
    lastBrightness = brightness;
    lastKey = pressedKey;
  }
}
function keyPressed() { pressedKey = key; }
function keyReleased() { pressedKey = ''; }
