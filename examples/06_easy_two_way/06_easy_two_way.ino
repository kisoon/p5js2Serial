// 06. p5.js의 클릭·키 입력으로 LED를 제어하고 A0 값을 보내기
unsigned long lastSent = 0;
double mouseX = 0;
double mouseY = 0;
String pressedKey = "";

void readDatas();
void receiveData(int count, char* values[]);
bool readNumber(const char* text, double& value);
template<typename T> void writeField(T value);
template<typename T> void sendData(const T& value);
template<typename T, typename U, typename... Rest>
void sendData(const T& first, const U& second, const Rest&... rest);

void setup() {
  Serial.begin(9600);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(9, OUTPUT); // Uno D9 → 저항 → LED → GND
}

void loop() {
  readDatas();

  // 클릭 위치와 키 이름을 작품에 적용합니다.
  long pixel = constrain(mouseX, 0, 399);
  analogWrite(9, map(pixel, 0, 399, 0, 255));
  if (pressedKey == "a") {
    digitalWrite(LED_BUILTIN, HIGH);
  } else {
    digitalWrite(LED_BUILTIN, LOW);
  }

  if (millis() - lastSent >= 50) {
    lastSent = millis();
    sendData(analogRead(A0), "sensor,A0");
  }
}

void receiveData(int count, char* values[]) {
  if (count == 1) {
    // 키를 누르면 키 이름, 떼면 빈 문자열을 받습니다.
    pressedKey = values[0];
  } else if (count == 2) {
    double x, y;
    if (readNumber(values[0], x) && readNumber(values[1], y)) {
      mouseX = x;
      mouseY = y;
    }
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

// 한 값 안의 쉼표, 역슬래시, 줄바꿈을 글자 그대로 전달합니다.
void writeText(const char* text) {
  while (*text) {
    char ch = *text++;
    if (ch == '\n') Serial.print("\\n");
    else if (ch == '\r') Serial.print("\\r");
    else {
      if (ch == ',' || ch == '\\') Serial.print('\\');
      Serial.print(ch);
    }
  }
}

void writeField(const char* text) { writeText(text); }
void writeField(char* text) { writeText(text); }
void writeField(const String& text) { writeText(text.c_str()); }
void writeField(char ch) {
  char text[] = {ch, 0};
  writeText(text);
}
void writeField(bool value) { Serial.print(value ? "true" : "false"); }
template<typename T> void writeField(T value) { Serial.print(value); }

template<typename T> void sendData(const T& value) {
  writeField(value);
  Serial.print('\n');
}

template<typename T, typename U, typename... Rest>
void sendData(const T& first, const U& second, const Rest&... rest) {
  writeField(first);
  Serial.print(',');
  sendData(second, rest...);
}
