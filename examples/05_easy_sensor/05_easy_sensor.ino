#include <P5Serial2.h>
P5Serial2 data(Serial);

void setup() { Serial.begin(9600); }

void loop() {
  int sensor = analogRead(A0);
  // 한 줄만 선택하세요. p5.js 코드는 세 경우 모두 같습니다.
  data.sendData(sensor);
  // data.sendData(sensor, 'A');
  // data.sendData(sensor, 'A', "조도 센서");
  delay(50);
}
