#include <P5Serial2.h>
P5Serial2 data(Serial);
unsigned long lastSent = 0;
void setup() {
  Serial.begin(9600);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(9, OUTPUT); // Uno: D9 -> resistor -> LED -> GND
}
void loop() {
  // p5 sends two fields: brightness (number), key (string).
  if (data.readData(2) && data.isNumber(0)) {
    int brightness = (int)constrain(data.number(0), 0, 255);
    analogWrite(9, brightness);
    // data.text(1) is the key string; compare with strcmp, e.g. "a".
    if (strcmp(data.text(1), "a") == 0) digitalWrite(LED_BUILTIN, HIGH);
    else digitalWrite(LED_BUILTIN, LOW);
  }
  // No readStringUntil(), toInt(), split or read timeout required.
  if (millis() - lastSent >= 20) {
    lastSent = millis();
    data.sendData(analogRead(A0), "sensor,A0");
  }
}
