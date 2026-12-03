// 04. 양방향 통신 : 센서 값을 보내면서 동시에 명령 받기
// 보내기: "512,1"  (가변저항, 버튼)
// 받기  : "1" → 13번 LED 켜기 / "0" → 끄기
// 배선: 가변저항 → A0 / 버튼 → D2와 GND / LED는 보드에 있는 13번(L) 사용

const int BUTTON_PIN = 2;

int updateDatas();
String readDatas(int position);
// 송신 함수 선언 · 사용 예는 아래 loop()에 있습니다.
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
  updateDatas();
  String command = readDatas(1);
  int ledState = (command == "1" || command == "true") ? HIGH : LOW;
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
char* readSerialLine() {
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

// 이 예제에서 사용할 수 있는 한 줄인지 확인합니다.
bool validPacket(int count, char* values[]) {
  return count == 1 && (!strcmp(values[0], "0") || !strcmp(values[0], "1") ||
                        !strcmp(values[0], "true") || !strcmp(values[0], "false"));
}

// 승인된 한 줄의 텍스트를 다음 갱신까지 보관합니다.
char savedPacket[161];
const char* savedValues[8];
int savedCount = 0;

int updateDatas() {
  char* line = readSerialLine();
  if (!line) return savedCount;
  size_t size = strlen(line) + 1;
  char* values[8];
  int count = splitValues(line, values, 8);
  if (validPacket(count, values)) {
    memcpy(savedPacket, line, size);
    for (int i = 0; i < count; ++i) savedValues[i] = savedPacket + (values[i] - line);
    savedCount = count;
  }
  return savedCount;
}

String readDatas(int position) {
  if (position < 1 || position > savedCount) return "";
  return savedValues[position - 1];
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
