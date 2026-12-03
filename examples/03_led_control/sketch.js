// 03. p5 → Arduino : 마우스로 LED 밝기 조절
// Arduino: 03_led_control.ino 업로드 (D9 핀에 LED)
// 마우스를 좌우로 움직이면 0 ~ 255 숫자를 아두이노로 보냄

let serial;
let ledValue = 0;    // 지금 밝기 (0 ~ 255)

function setup() {
  createCanvas(400, 400);
  serial = createSerial();
  createSerialButton(serial);
  // 연결될 때(다시 연결 포함) 아두이노가 다시 시작하므로 지금 밝기를 한 번 보냅니다.
  serial.on('connect', sendBrightness);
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

function mouseMoved() {
  updateBrightness();
}

function mouseDragged() {
  updateBrightness();
}

// 마우스 X 위치(0 ~ 400)를 밝기(0 ~ 255)로 바꾸고, 바뀌었을 때만 보냅니다.
function updateBrightness() {
  let next = constrain(int(map(mouseX, 0, width, 0, 255)), 0, 255);
  if (next != ledValue) {
    ledValue = next;
    sendBrightness();
  }
}

function sendBrightness() {
  serial.sendData(ledValue);   // 예: "128" 한 줄 (연결 전이면 보내지 않음)
}
