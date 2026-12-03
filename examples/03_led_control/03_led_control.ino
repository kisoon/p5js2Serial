// 03. p5에서 보낸 "128" 같은 숫자를 받아 LED 밝기로 사용
// 배선: D9 → 220Ω 저항 → LED(+) , LED(-) → GND

const int LED_PIN = 9;   // ~ 표시가 있는 PWM 핀

int updateDatas();
String readDatas(int position);

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  updateDatas();
  float brightness = readDatas(1).toFloat();
  analogWrite(LED_PIN, (int)constrain(brightness, 0, 255));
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

// 이 예제에서 사용할 수 있는 한 줄인지 확인합니다.
bool validPacket(int count, char* values[]) {
  double value;
  return count == 1 && readNumber(values[0], value);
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
