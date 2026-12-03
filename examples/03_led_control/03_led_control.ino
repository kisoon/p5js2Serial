// 03. p5에서 보낸 "128" 같은 숫자를 받아 LED 밝기로 사용
// 배선: D9 → 220Ω 저항 → LED(+) , LED(-) → GND

const int LED_PIN = 9;   // ~ 표시가 있는 PWM 핀

int brightness = 0;      // p5.js에서 마지막으로 받은 밝기 (0~255)

void readDatas();
void receiveData(int count, char* values[]);
bool readNumber(const char* text, double& value);

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  readDatas();
  analogWrite(LED_PIN, brightness);
}

void receiveData(int count, char* values[]) {
  double value;
  if (count == 1 && readNumber(values[0], value)) {
    brightness = (int)constrain(value, 0, 255);
  }
}

// ── 통신 함수 · 작품을 바꿀 때는 위쪽 코드를 수정하세요 ──
// 쉼표로 나눈 각 값의 시작 위치를 저장합니다. 잘못된 줄은 0을 반환합니다.
int splitValues(char* line, char* values[], int capacity) {
  int count = 1;
  char* out = line;
  values[0] = out;
  while (*line) {
    char ch = *line++;
    if (ch == '\\') {
      ch = *line++;
      if (ch == 'n') ch = '\n';
      else if (ch == 'r') ch = '\r';
      else if (ch != ',' && ch != '\\') return 0;
      *out++ = ch;
    } else if (ch == ',') {
      if (count == capacity) return 0;
      *out++ = 0;
      values[count++] = out;
    } else {
      *out++ = ch;
    }
  }
  *out = 0;
  return count;
}

// 한 줄이 완성되면 receiveData()를 호출합니다. 기다리는 동안 loop()는 계속 실행됩니다.
void readDatas() {
  const int maxBytes = 160;
  static char line[maxBytes + 2];  // 끝의 CR과 문자열 종료 문자 자리
  static int used = 0;
  static bool discard = false;
  while (Serial.available() > 0) {
    int next = Serial.read();
    if (next < 0) return;
    char ch = (char)next;
    if (ch == '\n') {
      if (used > 0 && line[used - 1] == '\r') used--;
      if (!discard && used <= maxBytes) {
        line[used] = 0;
        char* values[8];
        int count = splitValues(line, values, 8);
        if (count > 0) receiveData(count, values);
      }
      used = 0;
      discard = false;
      return;
    }
    if (ch == 0 || used == maxBytes + 1) discard = true;
    if (!discard) line[used++] = ch;
  }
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
