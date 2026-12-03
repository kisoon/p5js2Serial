let serial;
let num = 0;
let letter = '';
let message = '';
let count = 0;

function setup() {
  createCanvas(400, 300);
  serial = createSerial();
  createSerialButton(serial);
  serial.on('connect', () => { count = 0; });
  serial.on('line', () => { count = serial.updateDatas(); });
}

function draw() {
  num = Number(serial.readDatas(1));
  letter = serial.readDatas(2);
  message = serial.readDatas(3);

  background(30);
  fill(255);
  textSize(18);
  text(count + '개 수신', 20, 35);
  text(num + ' ' + letter + ' ' + message, 20, 65);
  fill(0, 200, 255);
  circle(width / 2, height / 2, map(num, 0, 1023, 10, 180));
}
