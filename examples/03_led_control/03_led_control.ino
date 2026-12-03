// 03. p5에서 보낸 "128" 같은 숫자를 받아 LED 밝기로 사용
// 배선: D9 → 220Ω 저항 → LED(+) , LED(-) → GND

#include <P5Serial2.h>
P5Serial2 data(Serial);

const int LED_PIN = 9;   // ~ 표시가 있는 PWM 핀

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  if (data.readDatas() && data.fieldCount() == 1 && data.isNumber()) {
    int value = constrain(data.number(), 0, 255);
    analogWrite(LED_PIN, value);
  }
}
