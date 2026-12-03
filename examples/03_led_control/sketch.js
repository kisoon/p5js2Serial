// 03. p5 → Arduino : 마우스로 LED 밝기 조절
// Arduino: 03_led_control.ino 업로드 (D9 핀에 LED)
// 마우스를 좌우로 움직이면 0 ~ 255 숫자를 아두이노로 보냄

let serial;
let ledValue = 0;    // 지금 보낼 밝기 (0 ~ 255)
let lastSent = -1;   // 마지막으로 보낸 밝기 (처음엔 아직 안 보냈으니 -1)

function setup() {
  createCanvas(400, 400);
  serial = createSerial();
  createSerialButton(serial);
  serial.on('connect', () => {
    lastSent = -1;
    sendBrightness();
  });
}

function mouseMoved() {
  sendBrightness();
}

function mouseDragged() {
  sendBrightness();
}

function sendBrightness() {
  ledValue = constrain(int(map(mouseX, 0, width, 0, 255)), 0, 255);
  if (serial.isOpen() && ledValue !== lastSent) {
    serial.sendData(ledValue);
    lastSent = ledValue;
  }
}

function draw() {
  background(ledValue, ledValue * 0.8, 0);

  // 글자 표시 (배경이 밝으면 검은 글자, 어두우면 흰 글자)
  if (ledValue > 128) {
    fill(0);
  } else {
    fill(255);
  }
  textSize(32);
  textAlign(CENTER, CENTER);
  text('밝기 ' + ledValue, width / 2, height / 2);
}
