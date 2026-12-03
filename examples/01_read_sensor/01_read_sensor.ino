// 01. 가변저항 값을 한 줄씩 보내기
// 배선: 가변저항 가운데 핀 → A0, 양쪽 → 5V / GND

// 송신 함수 선언 · 사용 예는 아래 loop()에 있습니다.
template<typename T> void writeField(T value);
template<typename T> void sendData(const T& value);
template<typename T, typename U, typename... Rest>
void sendData(const T& first, const U& second, const Rest&... rest);

void setup() {
  Serial.begin(9600);
}

void loop() {
  sendData(analogRead(A0));  // 예: "512" 한 줄
  delay(20);                       // 초당 50번이면 충분 (너무 빠르면 브라우저가 밀림)
}

// ── 통신 함수 · 작품을 바꿀 때는 위쪽 코드를 수정하세요 ──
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
