// 03. p5에서 보낸 "128" 같은 숫자를 받아 LED 밝기로 사용
// 배선: D9 → 220Ω 저항 → LED(+) , LED(-) → GND

const int LED_PIN = 9;   // ~ 표시가 있는 PWM 핀

int readDatas();

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  int brightness = readDatas();
  analogWrite(LED_PIN, brightness);
}

// ── 통신 함수 · 작품을 바꿀 때는 위쪽 코드를 수정하세요 ──
// 한 줄이 완성될 때까지 입력을 모읍니다. 아직 줄바꿈이 없으면 바로 돌아갑니다.
const char* readSerialLine() {
  const int maxBytes = 160;
  static char line[maxBytes + 2];
  static int used = 0;
  static bool discard = false;

  while (Serial.available() > 0) {
    int next = Serial.read();
    if (next < 0) break;
    char ch = (char)next;
    if (ch == '\n') {
      if (used > 0 && line[used - 1] == '\r') used--;
      line[used] = 0;
      bool valid = !discard && used <= maxBytes;
      used = 0;
      discard = false;
      return valid ? line : nullptr;
    }
    if (ch == 0 || used == maxBytes + 1) discard = true;
    if (!discard) line[used++] = ch;
  }
  return nullptr;
}

// 잘못된 숫자가 LED 출력에 적용되지 않도록 유한한 십진수만 읽습니다.
bool readNumber(const char* text, double& value) {
  while (*text == ' ' || *text == '\t') text++;
  if (*text == 0) return false;
  const char* start = text;
  while (*text && strchr("0123456789+-.eE", *text)) text++;
  const char* endOfNumber = text;
  while (*text == ' ' || *text == '\t') text++;
  if (*text || start == endOfNumber) return false;
  char* end;
  value = strtod(start, &end);
  return end == endOfNumber && isfinite(value);
}

int readDatas() {
  static int lastValue = 0;
  const char* line = readSerialLine();
  double value;
  if (line && readNumber(line, value)) {
    lastValue = (int)constrain(value, 0, 255);
  }
  return lastValue;
}
