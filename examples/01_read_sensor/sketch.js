// 01. 가변저항(A0) 값 받기
// Arduino: 01_read_sensor.ino 업로드 → "512" 같은 숫자를 한 줄씩 보냄
// 사용법: [아두이노 연결] 버튼 → 포트 선택

let serial;      // 아두이노와 연결하는 시리얼 객체
let value = 0;   // 아두이노에서 받은 숫자 (0 ~ 1023)

function setup() {
  createCanvas(400, 400);
  serial = createSerial();      // 시리얼 만들기 (기본 속도 9600)
  createSerialButton(serial);   // [아두이노 연결] 버튼 만들기

  // 아래 줄의 // 를 지우면, 전에 연결했던 아두이노에 버튼 없이 자동 연결됩니다.
  // serial.autoConnect();
}

function draw() {
  serial.updateDatas();                // 가장 최근에 받은 줄을 고릅니다.
  value = Number(serial.readDatas(1)); // 첫 번째 값 "512" → 512
  background(17);

  // 가변저항 값으로 원의 지름을 정합니다.
  let d = map(value, 0, 1023, 20, 360);
  noStroke();
  fill(0, 200, 255);
  circle(width / 2, height / 2, d);

  // 화면 아래에 글자 표시: 연결되었으면 숫자, 아니면 "연결 안 됨"
  fill(255);
  textSize(24);
  textAlign(CENTER, CENTER);
  if (serial.isOpen()) {
    text(value, width / 2, height - 40);
  } else {
    text('연결 안 됨', width / 2, height - 40);
  }
}
