// 05. 숫자·문자·문장을 함께 받기
// Arduino: 05_easy_sensor.ino 업로드 → loop()에서 고른 sendData 줄에 따라 값 1~3개를 보냄
// 사용법: [아두이노 연결] 버튼 → 포트 선택. 화면에 받은 값의 개수와 값이 표시됩니다.

let serial;
let count = 0;      // 이번 줄에 들어 있는 값의 개수
let num = 0;        // 1번: 센서값
let letter = '';    // 2번: 문자 (없으면 빈 글자)
let message = '';   // 3번: 문장 (없으면 빈 글자)

function setup() {
  createCanvas(400, 300);
  serial = createSerial();
  createSerialButton(serial);
}

function draw() {
  count = serial.updateDatas();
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
