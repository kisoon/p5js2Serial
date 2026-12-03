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
  serial.readDatas(receiveData);

  background(30);
  fill(255);
  textSize(18);
  text(count + '개 수신', 20, 35);
  text(num + ' ' + letter + ' ' + message, 20, 65);
  fill(0, 200, 255);
  circle(width / 2, height / 2, map(num, 0, 1023, 10, 180));
}

function receiveData(numberText, letterText = '', messageText = '') {
  num = int(numberText);
  letter = letterText;
  message = messageText;
  count = arguments.length;  // 이번에 실제로 받은 값의 개수
}
