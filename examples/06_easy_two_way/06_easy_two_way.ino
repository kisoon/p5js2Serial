// 06. p5.js의 클릭 좌표와 키로 LED를 제어하고, A0 값을 보내기
// 받기  : 1번 클릭 X, 2번 클릭 Y, 3번 누르고 있는 키 (키를 떼면 빈 글자)
// 보내기: 1번 A0 값, 2번 센서 이름 "sensor,A0" (쉼표가 든 글자도 보낼 수 있습니다)
// 배선: 가변저항 → A0 / D9 → 220Ω 저항 → LED → GND / 내장 LED(13번)

unsigned long lastSent = 0;

// ── 통신 함수 선언 · 모든 예제에서 같습니다. 수정하지 않아도 됩니다. ──
int updateDatas();
String readDatas(int position);
template<typename T> void writeField(T value);
template<typename T> void sendData(const T& value);
template<typename T, typename U, typename... Rest>
void sendData(const T& first, const U& second, const Rest&... rest);

void setup() {
  Serial.begin(9600);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(9, OUTPUT);
}

void loop() {
  updateDatas();
  int clickX = readDatas(1).toInt();   // 2번 값(클릭 Y)은 이 예제에서 쓰지 않습니다.
  String pressedKey = readDatas(3);

  // 클릭한 X(0~399)로 D9 LED 밝기를 정합니다.
  analogWrite(9, map(constrain(clickX, 0, 399), 0, 399, 0, 255));

  // a 키를 누르고 있는 동안 내장 LED를 켭니다.
  if (pressedKey == "a") {
    digitalWrite(LED_BUILTIN, HIGH);
  } else {
    digitalWrite(LED_BUILTIN, LOW);
  }

  // 50ms마다 센서값을 보냅니다. delay()를 쓰지 않아 받기가 멈추지 않습니다.
  if (millis() - lastSent >= 50) {
    lastSent = millis();
    sendData(analogRead(A0), "sensor,A0");
  }
}

// ── 통신 함수 · 모든 예제에서 같습니다. 수정하지 않아도 됩니다. ──
// 한 줄에 값은 최대 8개, 길이는 160바이트까지 받습니다. (한글은 글자당 3바이트)

char p5Incoming[160];       // 지금 도착하고 있는 줄
int p5IncomingLength = 0;
bool p5IncomingTooLong = false;
char p5Received[161];       // updateDatas()가 고른 줄
const char* p5Values[8];    // p5Received 안에서 각 값이 시작하는 위치
int p5ValueCount = 0;

// 완성된 줄을 쉼표로 나누고, \, \\ \n \r 표시를 원래 글자로 되돌립니다.
void p5SaveLine() {
  int length = 0;
  p5ValueCount = 1;
  p5Values[0] = p5Received;
  for (int i = 0; i < p5IncomingLength; i++) {
    char ch = p5Incoming[i];
    if (ch == ',') {
      if (p5ValueCount == 8) break;  // 9번째 값부터는 버립니다.
      p5Received[length++] = 0;
      p5Values[p5ValueCount++] = p5Received + length;
      continue;
    }
    if (ch == '\\' && i + 1 < p5IncomingLength) {
      char next = p5Incoming[i + 1];
      if (next == 'n') { ch = '\n'; i++; }
      else if (next == 'r') { ch = '\r'; i++; }
      else if (next == ',' || next == '\\') { ch = next; i++; }
    }
    p5Received[length++] = ch;
  }
  p5Received[length] = 0;
}

// 그동안 도착한 줄 가운데 가장 최근 줄을 고릅니다. 받은 값의 개수를 돌려줍니다.
// 아직 줄이 끝나지 않았으면 기다리지 않고 바로 돌아갑니다.
int updateDatas() {
  while (Serial.available() > 0) {
    char ch = Serial.read();
    if (ch == '\n') {
      if (!p5IncomingTooLong) p5SaveLine();
      p5IncomingLength = 0;
      p5IncomingTooLong = false;
    } else if (ch != '\r') {
      if (p5IncomingLength < 160) p5Incoming[p5IncomingLength++] = ch;
      else p5IncomingTooLong = true;  // 너무 긴 줄은 통째로 버립니다.
    }
  }
  return p5ValueCount;
}

// updateDatas()가 고른 줄에서 순번(1부터)의 값을 글자(String)로 돌려줍니다.
// 그 순번에 값이 없으면 빈 글자 ""입니다.
String readDatas(int position) {
  if (position < 1 || position > p5ValueCount) return "";
  return p5Values[position - 1];
}

// 값 안의 쉼표, 역슬래시, 줄바꿈을 표시로 바꿔 보냅니다.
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
void writeField(bool value) { Serial.print(value ? 1 : 0); }  // true는 1, false는 0
template<typename T> void writeField(T value) { Serial.print(value); }

// 값들을 쉼표로 이어 한 줄로 보냅니다. 예: sendData(512, 'A') → "512,A"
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
