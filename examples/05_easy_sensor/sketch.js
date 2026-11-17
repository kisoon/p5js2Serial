// SENSOR_COUNT를 Arduino와 동일하게 1 또는 2로 설정합니다.
const SENSOR_COUNT = 2;
let serial;
let sensorValues = [0, 0];
function setup() {
  createCanvas(400, 300);
  serial = createSerial();
  createSerialButton(serial);
}
function draw() {
  // 한 패킷씩 꺼냅니다. null은 새 데이터가 없다는 뜻입니다.
  const received = serial.readData(SENSOR_COUNT, 'number');
  if (received !== null) {
    sensorValues = SENSOR_COUNT === 1 ? [received] : received;
  }
  background(30);
  fill(255);
  textSize(20);
  text('센서: ' + sensorValues.join(', '), 20, 50);
  fill(0, 200, 255);
  circle(width / 2, height / 2, map(sensorValues[0], 0, 1023, 10, 180));
}
