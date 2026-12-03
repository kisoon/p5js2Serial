// 06. 클릭 좌표·키 보내기와 센서값 받기
// Arduino: 06_easy_two_way.ino 업로드
//   Arduino → p5 : 1번 A0 값, 2번 센서 이름 "sensor,A0"
//   p5 → Arduino : 1번 클릭 X, 2번 클릭 Y, 3번 누르고 있는 키 (떼면 빈 글자)
// 사용법: [아두이노 연결] → 캔버스를 클릭하면 X 위치로 D9 LED 밝기가 바뀌고,
//         a 키를 누르고 있는 동안 내장 LED가 켜짐

let serial;
let sensor = 0;
let label = '';
let clickX = 0;
let clickY = 0;
let pressedKey = '';

function setup() {
  const canvas = createCanvas(400, 300);
  canvas.mousePressed(sendMouse);
  serial = createSerial();
  createSerialButton(serial);
  // 연결될 때(다시 연결 포함) 아두이노가 다시 시작하므로 지금 상태를 한 번 보냅니다.
  serial.on('connect', sendControls);
}

function draw() {
  serial.updateDatas();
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
