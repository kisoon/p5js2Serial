// Compile the actual .ino files with Arduino core stubs and run their loop().
#include "arduino-mock/Arduino.h"
#include <cassert>
#include <math.h>
#include <stdlib.h>
#include <string.h>

struct UnoSerial : Stream { void begin(long) {} } Serial;
enum { A0, A1, INPUT_PULLUP, OUTPUT, LED_BUILTIN, LOW = 0, HIGH = 1 };
int pwm, led;
int analogRead(int pin) { return pin == A0 ? 512 : 300; }
int digitalRead(int) { return LOW; }
unsigned long millis() { return 250; }
void pinMode(int, int) {}
void delay(int) {}
void analogWrite(int, int value) { pwm = value; }
void digitalWrite(int, int value) { led = value; }
double constrain(double x, int lo, int hi) { return x < lo ? lo : x > hi ? hi : x; }
long map(long x, long a, long b, long c, long d) { return (x-a)*(d-c)/(b-a)+c; }

namespace sensor {
#include "../examples/01_read_sensor/01_read_sensor.ino"
}
namespace multi {
#include "../examples/02_multi_values/02_multi_values.ino"
}
namespace brightness {
#include "../examples/03_led_control/03_led_control.ino"
}
namespace toggle {
#include "../examples/04_two_way/04_two_way.ino"
}
namespace mixed {
#include "../examples/05_easy_sensor/05_easy_sensor.ino"
}
namespace mouseKey {
#include "../examples/06_easy_two_way/06_easy_two_way.ino"
}

int main() {
  // Sending: numbers, characters, text with commas, true/false as 1/0.
  sensor::loop();
  multi::loop();
  mixed::loop();
  mixed::sendData("007", ',', String("조도, 센서"), true, false);
  assert(Serial.output == "512\n512,300,1\n512\n007,\\,,조도\\, 센서,1,0\n");

  // 03: brightness starts at 0 and changes only when a line is complete.
  pwm = -1;
  Serial.input = "12";
  brightness::loop();
  assert(pwm == 0);
  Serial.input = "8\r\n";
  brightness::loop();
  assert(pwm == 128);
  // Several lines between two loop() calls: the newest one wins.
  Serial.input = "10\n20\n30\n";
  brightness::loop();
  assert(pwm == 30);
  Serial.input = "300\n";
  brightness::loop();
  assert(pwm == 255);
  Serial.input = "-5\n";
  brightness::loop();
  assert(pwm == 0);
  // 160 bytes fit; a longer line is skipped and reception continues.
  Serial.input = "5" + std::string(159, ' ') + "\n";
  brightness::loop();
  assert(pwm == 5);
  Serial.input = std::string(161, '9') + "\n77\n";
  brightness::loop();
  assert(pwm == 77);
  Serial.input = std::string(300, '9');
  brightness::loop();
  Serial.input = "\n";
  brightness::loop();
  assert(pwm == 77);

  // 04: 1 turns the LED on, 0 turns it off, while sensor values keep going out.
  led = -1;
  Serial.output.clear();
  Serial.input = "1\n";
  toggle::loop();
  assert(led == HIGH && Serial.output == "512,1\n");
  Serial.input = "0\n";
  toggle::loop();
  assert(led == LOW);

  // 06: click X sets D9, key "a" lights the built-in LED, text values keep commas.
  Serial.output.clear();
  Serial.input = "399,20,a\n";
  mouseKey::loop();
  assert(pwm == 255 && led == HIGH && Serial.output == "512,sensor\\,A0\n");
  Serial.input = "0,30,\n";
  mouseKey::loop();
  assert(pwm == 0 && led == LOW);
  Serial.input = "200,0,\\,\n";
  mouseKey::loop();
  assert(pwm == 127 && led == LOW && mouseKey::readDatas(3) == ",");

  // Shared receive code: up to 8 values, escapes, empty lines, unfinished lines.
  Serial.input = "1,2,3,4,5,6,7,8,9\n";
  assert(mouseKey::updateDatas() == 8);
  assert(mouseKey::readDatas(8) == "8" && mouseKey::readDatas(9) == "" && mouseKey::readDatas(0) == "");
  Serial.input = "a\\\\b\\nc,d\\q,e\\\n";
  assert(mouseKey::updateDatas() == 3);
  assert(mouseKey::readDatas(1) == "a\\b\nc" && mouseKey::readDatas(2) == "d\\q" && mouseKey::readDatas(3) == "e\\");
  Serial.input = "\n";
  assert(mouseKey::updateDatas() == 1 && mouseKey::readDatas(1) == "");
  Serial.input = "5,6\n7";
  assert(mouseKey::updateDatas() == 2 && mouseKey::readDatas(2) == "6");
  Serial.input = "\n";
  assert(mouseKey::updateDatas() == 1 && mouseKey::readDatas(1) == "7");
}
