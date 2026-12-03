# p5js2Serial

Arduino Uno와 p5.js 스케치가 USB로 값을 주고받습니다. **Arduino에는 설치할 라이브러리가 없고**, p5.js에는 [p5.serial2.js](lib/p5.serial2.js) 파일 하나만 추가합니다. 양쪽 모두 같은 이름의 함수 세 개를 사용합니다.

| 하는 일 | p5.js | Arduino |
|---|---|---|
| 값 보내기 (한 줄) | `serial.sendData(a, b, ...)` | `sendData(a, b, ...)` |
| 가장 최근에 받은 줄 고르기 | `serial.updateDatas()` | `updateDatas()` |
| 고른 줄에서 값 꺼내기 (1부터) | `serial.readDatas(1)` → 글자 | `readDatas(1)` → `String` |
| 꺼낸 값을 숫자로 바꾸기 | `Number(serial.readDatas(1))` | `readDatas(1).toInt()`, `.toFloat()` |

## 처음 실행하기

1. 저장소를 내려받아 압축을 풉니다. 데이터 통신이 되는 USB 케이블로 Uno를 연결합니다.
2. [01 가변저항 예제](examples/01_read_sensor)의 `01_read_sensor.ino`를 Arduino IDE로 엽니다. 보드와 포트를 선택해 업로드한 뒤 **시리얼 모니터와 플로터를 닫습니다.** 가변저항 가운데 단자는 A0, 양쪽 단자는 5V와 GND에 연결합니다.
3. 예제 웹 페이지를 엽니다. 둘 중 편한 방법을 쓰세요.
   - VS Code: 저장소 폴더를 열고 `examples/01_read_sensor/index.html`에서 **Open with Live Server**
   - 터미널: 저장소 **최상위 폴더**에서 `python -m http.server 8000`(Windows) 또는 `python3 -m http.server 8000`(macOS) 실행 후 Chrome·Edge에서 `http://localhost:8000/examples/01_read_sensor/` 열기
4. **아두이노 연결**을 누르고 Uno 포트를 선택합니다. 가변저항을 돌려 숫자와 원의 크기가 바뀌는지 확인합니다. 다른 예제로 넘어갈 때는 **연결 끊기**를 누른 뒤 그 예제의 `.ino`를 업로드합니다.

예제의 `index.html`은 p5.js를 인터넷(CDN)에서 불러오므로 처음 열 때 인터넷 연결이 필요합니다.

## 받기: `updateDatas()` 다음 `readDatas(순번)`

`draw()`(p5.js) 또는 `loop()`(Arduino)의 앞부분에서 `updateDatas()`를 **한 번** 호출하고, 그 뒤에 필요한 순번을 읽습니다.

```js
// p5.js — Arduino가 sendData(analogRead(A0), 'A', "조도, 센서")를 보낼 때
function draw() {
  const count = serial.updateDatas();          // 이번 줄의 값 개수 (처음엔 0)
  const sensor = Number(serial.readDatas(1));  // "512" → 512
  const letter = serial.readDatas(2);          // "A"
  const message = serial.readDatas(3);         // "조도, 센서"
}
```

- 그동안 여러 줄이 도착했으면 **가장 최근 줄**을 고릅니다. 화면이 느리게 그려지거나 탭을 잠시 숨겨도 값이 뒤처지지 않습니다.
- 새 줄이 없으면 앞에서 고른 값을 그대로 유지합니다. 처음 받기 전에는 빈 글자 `""`이고, `Number("")`는 0입니다.
- 순번은 **1부터** 셉니다. 그 순번에 값이 없으면 빈 글자입니다. `readDatas(0)`을 쓰거나 `updateDatas()`를 빠뜨리면 브라우저 콘솔에 바르게 고치는 방법이 표시됩니다.
- 모든 줄을 하나도 빠짐없이 처리해야 하면 `serial.on('line', (line) => { ... })`을 사용하세요.

## 보내기: `sendData(...)`

`sendData()` 한 번이 한 줄입니다. 숫자, 한 글자, 문장을 섞어 보낼 수 있습니다. 문장 안의 쉼표·역슬래시·줄바꿈은 양쪽이 자동으로 처리합니다. `true`/`false`는 `1`/`0`으로 보냅니다.

```cpp
// Arduino 03 — p5.js가 serial.sendData(128)을 보낼 때
void loop() {
  updateDatas();
  int brightness = readDatas(1).toInt();   // "128" → 128
  analogWrite(9, constrain(brightness, 0, 255));
}
```

Uno는 브라우저가 포트를 열 때마다 다시 시작합니다. 그래서 p5.js에서 LED 같은 **상태**를 보내는 예제는 연결될 때 지금 상태를 한 번 더 보냅니다.

```js
serial.on('connect', sendLed);   // 처음 연결, 다시 연결 모두
```

연결되기 전에 `sendData()`를 불러도 오류 없이 아무것도 보내지 않습니다.

## Arduino 코드의 구조

각 예제 `.ino`는 파일 하나로 업로드합니다. 파일은 세 부분입니다.

1. 맨 위 **통신 함수 선언** 6줄
2. 작품 코드: `setup()`, `loop()`, 핀 번호 등 — **여기만 고칩니다**
3. 맨 아래 **통신 함수**

1과 3은 여섯 예제에서 글자 하나까지 같습니다. 새 작품을 시작할 때는 가장 비슷한 예제의 `.ino`를 복사한 뒤 2만 바꾸면 보내기와 받기를 모두 쓸 수 있습니다.

- 한 줄에 값은 최대 8개, 길이는 160바이트까지 받습니다. 한글은 글자당 3바이트입니다.
- 받는 스케치에서 `delay()`를 길게 쓰면 그만큼 반응이 늦어집니다. [06 예제](examples/06_easy_two_way/06_easy_two_way.ino)처럼 `millis()`로 보내는 간격을 조절하세요.
- 브라우저가 포트를 쓰는 동안에는 시리얼 모니터를 열 수 없습니다. 같은 포트로 `Serial.println()`을 직접 쓰면 p5.js에 그 줄이 그대로 전달되니, 보낼 값은 `sendData()`로만 보내세요.

## 예제 6개

| 예제 | Arduino → p5.js | p5.js → Arduino | 준비와 확인 |
|---|---|---|---|
| [01 센서 하나](examples/01_read_sensor) | 1번 A0 | — | 가변저항을 돌리면 원의 크기가 바뀝니다. |
| [02 센서 세 개](examples/02_multi_values) | 1번 A0, 2번 A1, 3번 버튼 | — | 가변저항 2개와 D2–GND 버튼. 막대 두 개의 길이와 원의 색이 바뀝니다. |
| [03 LED 밝기](examples/03_led_control) | — | 1번 밝기 | D9에 220Ω 저항과 LED. 마우스를 좌우로 움직이면 밝기가 바뀝니다. |
| [04 양방향](examples/04_two_way) | 1번 A0, 2번 버튼 | 1번 켜짐 1 / 꺼짐 0 | A0 가변저항과 D2–GND 버튼으로 공을 움직이고 색을 바꿉니다. 캔버스를 클릭하면 내장 LED가 켜지거나 꺼집니다. |
| [05 값 개수와 종류](examples/05_easy_sensor) | 1번 A0, 2번 문자, 3번 문장 (고른 줄에 따라) | — | A0 가변저항. `.ino`에서 `sendData` 한 줄을 고르면 받은 개수와 값이 표시됩니다. |
| [06 좌표·키·센서](examples/06_easy_two_way) | 1번 A0, 2번 센서 이름 | 1번 클릭 X, 2번 클릭 Y, 3번 키 | A0 가변저항과 D9 LED. 클릭한 X로 밝기를 바꾸고 `a`를 누르는 동안 내장 LED를 켭니다. |

각 예제는 **같은 폴더의 `.ino`와 `sketch.js`를 한 쌍**으로 사용하세요.

## 내 p5.js 스케치에서 사용하기

[p5.serial2.js](lib/p5.serial2.js)를 스케치 폴더에 넣고 `index.html`에서 p5.js **다음에** 불러옵니다.

```html
<script src="https://cdn.jsdelivr.net/npm/p5@2.0.0/lib/p5.min.js"></script>
<script src="p5.serial2.js"></script>
<script src="sketch.js"></script>
```

p5.js Web Editor에서 파일을 올리지 않고 쓰려면 두 번째 줄을 아래 주소로 바꾸세요.

```html
<script src="https://cdn.jsdelivr.net/gh/kisoon/p5js2Serial@main/lib/p5.serial2.js"></script>
```

01번 Arduino 코드와 짝지어 쓸 수 있는 가장 짧은 `sketch.js`입니다.

```js
let serial;

function setup() {
  createCanvas(400, 300);
  serial = createSerial();        // 9600 baud
  createSerialButton(serial);     // [아두이노 연결] 버튼
}

function draw() {
  serial.updateDatas();
  const sensor = Number(serial.readDatas(1));
  background(240);
  circle(width / 2, height / 2, map(sensor, 0, 1023, 10, 200));
}
```

| p5.js 함수 | 용도 |
|---|---|
| `createSerial()`, `createSerial(115200)` | 시리얼을 만듭니다. 속도는 Arduino의 `Serial.begin()`과 같아야 합니다. |
| `createSerialButton(serial)` | 연결·연결 끊기 버튼을 만듭니다. |
| `serial.autoConnect()` | 전에 허락한 포트에 버튼 없이 연결을 시도합니다. `setup()`에서 사용할 수 있습니다. |
| `serial.open()`, `serial.close()`, `serial.isOpen()` | 버튼 없이 직접 연결하거나 끊거나 상태를 확인합니다. `open()`은 클릭·키 입력 안에서만 동작합니다. |
| `serial.updateDatas()`, `serial.readDatas(순번)` | 가장 최근 줄을 고르고 값을 꺼냅니다. |
| `serial.sendData(a, b, ...)` | 값을 한 줄로 보냅니다. |
| `serial.on('connect' \| 'disconnect' \| 'line' \| 'error', 함수)` | 연결, 연결 끊김, 줄 하나 도착, 문제 발생 때 함수를 실행합니다. |

## 잘 되지 않을 때

| 증상 | 확인할 곳 |
|---|---|
| 연결 버튼이 비활성 상태 | Web Serial을 지원하는 데스크톱 Chrome·Edge에서 `http://localhost` 또는 HTTPS로 엽니다. |
| 포트가 없거나 이미 사용 중 | USB 케이블, 선택한 보드·포트, Arduino 시리얼 모니터·플로터와 다른 탭의 연결을 확인합니다. |
| 값이 0에서 바뀌지 않음 | `draw()`에서 `serial.updateDatas()`를 호출했는지, 순번이 1부터인지 확인합니다. 브라우저 콘솔(F12)에 안내가 있는지 봅니다. |
| 숫자가 `NaN`으로 표시됨 | Arduino가 숫자가 아닌 글자를 보내고 있습니다. `setup()`에 `serial.on('line', console.log)`를 추가하면 받은 줄이 콘솔에 그대로 보입니다. |
| 콘솔에 "받은 글자가 깨져 있습니다" | p5.js의 `createSerial()` 속도와 Arduino의 `Serial.begin()` 속도를 같게 맞춥니다. 예제는 모두 9600입니다. |
| LED가 반응하지 않음 | 같은 예제의 두 파일인지, 내장 LED와 D9 중 어느 쪽인지, LED 극성과 저항을 확인합니다. |
| 업로드가 안 됨 | 브라우저에서 **연결 끊기**를 누른 뒤 다시 업로드합니다. |
| `serial.readData()는 없습니다` 같은 오류 | 비슷한 이름이나 예전 함수(`readData`, `updateData`, `sendDatas`, `lastLine`, `println` 등)를 썼습니다. 오류 메시지에 나온 함수로 바꿉니다. |

## v0.4.0에서 바뀐 점

- `updateDatas()`가 쌓인 줄을 하나씩 꺼내지 않고 **가장 최근 줄**을 고릅니다. Arduino 쪽 `updateDatas()`도 같습니다.
- Arduino 예제 여섯 개가 같은 통신 함수를 사용합니다. 받을 줄의 형식을 검사하던 `validPacket()`은 없앴습니다.
- p5.js 함수를 위 표의 것으로 줄였습니다. `readData()`, `readDatas('int', ...)`, `readDatas(함수)`, `lastLine()`, `readLine()`, `println()`, `write()` 등은 없어졌습니다.
- 따로 설치하던 Arduino 라이브러리(`arduino/P5Serial2`)를 없앴습니다.

## 개발 검증

저장소 최상위에서 Node.js 18 이상과 C++11 컴파일러로 실행합니다.

```sh
node --test tests/*.test.cjs
g++ -std=c++11 -Wall -Wextra -Werror tests/standalone-examples.cpp -o /tmp/p5-examples && /tmp/p5-examples
```

C++ 테스트는 모의 Arduino 코어로 여섯 예제의 `.ino`를 그대로 컴파일하고 `loop()`를 실행합니다. 실제 보드 컴파일이나 USB 통신 시험을 대신하지는 않습니다. 라이선스는 [MIT](LICENSE)입니다.
