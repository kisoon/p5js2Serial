let serial;
let sensor = 0;
let label = '';

function setup() {
  const canvas = createCanvas(400, 300);
  serial = createSerial();
  createSerialButton(serial);
  canvas.mousePressed(sendMouse);
}

function sendMouse() {
  serial.sendData(mouseX, mouseY);
}

function keyPressed() {
  serial.sendData(key);
}

function keyReleased() {
  serial.sendData('');
}

function draw() {
  const values = serial.readDatas();
  if (values !== null) {
    sensor = int(values[0]);
    label = '';
    if (values.length >= 2) {
      label = values[1];
    }
  }
  background(30);
  fill(255);
  textSize(17);
  text(label + ' ' + sensor, 20, 45);
  text('캔버스 클릭 위치의 X값 → D9 LED 밝기', 20, 85);
  text('a 키를 누르고 있는 동안 → 내장 LED 켜기', 20, 120);
}
