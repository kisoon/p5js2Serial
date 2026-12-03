// 04. 양방향 통신 : 센서 값을 보내면서 동시에 명령 받기
// 보내기: "512,1"  (가변저항, 버튼)
// 받기  : "1" → 13번 LED 켜기 / "0" → 끄기
// 배선: 가변저항 → A0 / 버튼 → D2와 GND / LED는 보드에 있는 13번(L) 사용

const int BUTTON_PIN = 2;

int readDatas();
template<typename T> void writeField(T value);
template<typename T> void sendData(const T& value);
template<typename T, typename U, typename... Rest>
void sendData(const T& first, const U& second, const Rest&... rest);

void setup() {
  Serial.begin(9600);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_BUILTIN, OUTPUT);   // Uno에서는 LED_BUILTIN = 13번 핀 (보드에 따라 다름)
}

void loop() {
  // ---------- 받기 ----------
  int ledState = readDatas();
  digitalWrite(LED_BUILTIN, ledState);

  // ---------- 보내기 ----------
  int pot = analogRead(A0);
  int button = 0;
  if (digitalRead(BUTTON_PIN) == LOW) {
    button = 1;
  }

  sendData(pot, button);

  delay(20);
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

int readDatas() {
  static int lastValue = LOW;
  const char* line = readSerialLine();
  if (line) {
    if (strcmp(line, "1") == 0 || strcmp(line, "true") == 0) lastValue = HIGH;
    if (strcmp(line, "0") == 0 || strcmp(line, "false") == 0) lastValue = LOW;
  }
  return lastValue;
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
