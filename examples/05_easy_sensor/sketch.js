let serial;
let num = 0;
let letter = '';
let message = '';
let count = 0;

function setup() {
  createCanvas(400, 300);
  serial = createSerial();
  createSerialButton(serial);
}

function draw() {
  const values = serial.readDatas();
  if (values !== null) {
    count = values.length;
    num = int(values[0]);  // "512" → 512
    letter = '';
    message = '';
    if (count >= 2) {
      letter = values[1];
    }
    if (count >= 3) {
      message = values[2];
    }
  }

  background(30);
  fill(255);
  textSize(18);
  text(count + '개 수신', 20, 35);
  if (count > 0) {
    text(num + ' ' + letter + ' ' + message, 20, 65);
    fill(0, 200, 255);
    circle(width / 2, height / 2, map(num, 0, 1023, 10, 180));
  }
}
