let serial;
let sensor = 0;
let label = '';
let clickX = 0;
let clickY = 0;
let pressedKey = '';

function setup() {
  const canvas = createCanvas(400, 300);
  serial = createSerial();
  createSerialButton(serial);
  serial.on('line', () => serial.updateDatas());
  serial.on('connect', sendControls);
  canvas.mousePressed(sendMouse);
}

function draw() {
  sensor = Number(serial.readDatas(1));
  label = serial.readDatas(2);
  background(30);
  fill(255);
  textSize(17);
  text(label + ' ' + sensor, 20, 45);
  text('캔버스 클릭 위치의 X값 → D9 LED 밝기', 20, 85);
  text('a 키를 누르고 있는 동안 → 내장 LED 켜기', 20, 120);
}


function sendMouse() {
  clickX = mouseX;
  clickY = mouseY;
  sendControls();
}

function keyPressed() {
  pressedKey = key;
  sendControls();
}

function keyReleased() {
  pressedKey = '';
  sendControls();
}

function sendControls() {
  serial.sendData(clickX, clickY, pressedKey);  // 1: X, 2: Y, 3: 키
}
