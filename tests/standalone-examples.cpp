// Compile the actual .ino files with Arduino core stubs and no add-on include path.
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
  sensor::loop();
  multi::loop();
  mixed::loop();
  mixed::sendData("007", ',', String("조도, 센서"));
  assert(Serial.output == "512\n512,300,1\n512\n007,\\,,조도\\, 센서\n");

  pwm = -1;
  Serial.input = "12";
  brightness::loop();
  assert(pwm == 0);  // Initial brightness until a line is complete.
  Serial.input = "8\r\n";
  assert(brightness::readDatas().brightness == 128 && pwm == 0);
  brightness::loop();
  assert(pwm == 128);
  Serial.input = "bad\\q\n12x\n2,4\n" + std::string(161, '9') + "\n255\n";
  for (int i = 0; i < 4; i++) {
    brightness::loop();
    assert(pwm == 128);
  }
  brightness::loop();
  assert(pwm == 255);

  Serial.input = "0\n";
  brightness::loop();
  assert(pwm == 0);

  Serial.input = "-2\n300\n";
  assert(brightness::readDatas().brightness == 0);
  assert(brightness::readDatas().brightness == 255);
  assert(brightness::readDatas().brightness == 255);

  led = LOW;
  Serial.input = "1\n";
  assert(toggle::readDatas().ledState == HIGH && led == LOW);
  toggle::loop();
  assert(led == HIGH);
  Serial.input = "0\n";
  toggle::loop();
  assert(led == LOW);
  Serial.input = "399,20\n";
  Serial.output.clear();
  const mouseKey::ReceivedData& click = mouseKey::readDatas();
  assert(click.mouseX == 399 && click.mouseY == 20 && pwm == 0);
  Serial.input = "8,broken\n";
  const mouseKey::ReceivedData& afterInvalid = mouseKey::readDatas();
  assert(afterInvalid.mouseX == 399 && afterInvalid.mouseY == 20);
  mouseKey::loop();
  assert(pwm == 255 && Serial.output == "512,sensor\\,A0\n");
  Serial.input = "a\n";
  assert(mouseKey::readDatas().pressedKey == "a" && led == LOW);
  mouseKey::loop();
  assert(led == HIGH);
  Serial.input = "0,30\n";
  mouseKey::loop();
  assert(pwm == 0 && led == HIGH && mouseKey::readDatas().mouseY == 30);
  Serial.input = "\n";
  mouseKey::loop();
  assert(led == LOW && mouseKey::readDatas().pressedKey == "");
}
