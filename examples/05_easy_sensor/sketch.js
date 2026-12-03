let serial;
let values = [];

function setup() {
  createCanvas(400, 300);
  serial = createSerial();
  createSerialButton(serial);
}

function draw() {
  const received = serial.readFields('int', 'char', 'string');
  if (received !== null) values = received;

  background(30);
  fill(255);
  textSize(18);
  text(values.length + '개 수신  ' + values.join(' / '), 20, 40);
  if (values.length > 0) {
    fill(0, 200, 255);
    circle(width / 2, height / 2, map(values[0], 0, 1023, 10, 180));
  }
}
