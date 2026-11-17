#include <P5Serial2.h>
P5Serial2 data(Serial);
const int SENSOR_COUNT = 2; // 1 or 2: match sketch.js
void setup() { Serial.begin(9600); }
void loop() {
  if (SENSOR_COUNT == 1) data.sendData(analogRead(A0));
  else data.sendData(analogRead(A0), analogRead(A1));
  delay(20);
}
