// 02. 여러 값을 쉼표로 묶어 한 줄로 보내기 → "512,300,1"
// 배선: 가변저항 2개 → A0, A1 / 푸시버튼 → D2와 GND (내부 풀업 사용)

const int BUTTON_PIN = 2;

// 송신 함수 선언 · 사용 예는 아래 loop()에 있습니다.
template<typename T> void writeField(T value);
template<typename T> void sendData(const T& value);
template<typename T, typename U, typename... Rest>
void sendData(const T& first, const U& second, const Rest&... rest);

void setup() {
  Serial.begin(9600);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
}

void loop() {
  int pot1 = analogRead(A0);
  int pot2 = analogRead(A1);

  int button = 0;
  if (digitalRead(BUTTON_PIN) == LOW) {   // 풀업이라 누르면 LOW
    button = 1;
  }

  sendData(pot1, pot2, button);  // p5 수신 함수의 매개변수 순서
  delay(20);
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
