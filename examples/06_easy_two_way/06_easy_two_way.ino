#include <P5Serial2.h>
P5Serial2 data(Serial);
unsigned long lastSent = 0;

void setup() {
  Serial.begin(9600);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(9, OUTPUT); // Uno D9 → 저항 → LED → GND
}

void loop() {
  if (data.readFields()) {
    if (data.fieldCount() == 2 && data.isNumber(0) && data.isNumber(1)) {
      // 400픽셀 캔버스의 두 좌표 중 X값으로 밝기를 조절합니다.
      long x = constrain(data.number(0), 0, 399);
      analogWrite(9, map(x, 0, 399, 0, 255));
    } else if (data.fieldCount() == 1) {
      digitalWrite(LED_BUILTIN, strcmp(data.text(), "a") == 0 ? HIGH : LOW);
    }
  }
  if (millis() - lastSent >= 50) {
    lastSent = millis();
    data.sendData(analogRead(A0), "sensor,A0");
  }
}
