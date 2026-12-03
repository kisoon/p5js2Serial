// 04. 양방향 통신 : 센서 값을 보내면서 동시에 명령 받기
// 보내기: "512,1"  (가변저항, 버튼)
// 받기  : "1" → 13번 LED 켜기 / "0" → 끄기
// 배선: 가변저항 → A0 / 버튼 → D2와 GND / LED는 보드에 있는 13번(L) 사용

const int BUTTON_PIN = 2;
int ledState = LOW;  // p5.js에서 받은 켜기·끄기 상태

void readDatas();
void receiveData(int count, char* values[]);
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
  readDatas();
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

void receiveData(int count, char* values[]) {
  if (count != 1) return;
  const char* command = values[0];
  if (strcmp(command, "1") == 0 || strcmp(command, "true") == 0) {
    ledState = HIGH;
  } else if (strcmp(command, "0") == 0 || strcmp(command, "false") == 0) {
    ledState = LOW;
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
