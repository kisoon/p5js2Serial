# p5js2Serial

Arduino Uno와 p5.js 스케치가 USB로 값을 주고받습니다. **보낼 때는 `sendData(...)`, 받을 때는 `updateDatas()`로 한 줄을 고른 뒤 `readDatas(순번)`**을 사용합니다. 순번은 1부터 시작합니다. 예제의 Arduino 코드는 각각 `.ino` 파일 하나로 실행할 수 있습니다.

## 처음 실행하기

1. 저장소를 내려받아 압축을 풉니다. 데이터 통신이 가능한 USB 케이블로 Uno를 연결합니다.
2. [01 가변저항 예제](examples/01_read_sensor)의 `01_read_sensor.ino`를 Arduino IDE로 엽니다. 보드와 포트를 선택해 업로드하고 **시리얼 모니터와 플로터를 닫습니다.** 가변저항 가운데 단자는 A0, 양쪽 단자는 5V와 GND에 연결합니다.
3. 저장소 **최상위 폴더**에서 `python3 -m http.server 8000`을 실행하고 데스크톱 Chrome 또는 Edge로 [01 예제 화면](http://localhost:8000/examples/01_read_sensor/)을 엽니다. VS Code에서는 저장소를 열고 예제의 `index.html`에 **Open with Live Server**를 사용해도 됩니다.
4. **아두이노 연결**을 누르고 같은 포트를 선택합니다. 가변저항을 돌려 숫자와 원의 크기가 변하는지 확인합니다. 다른 예제로 넘어갈 때는 **연결 끊기**를 누른 뒤 그 예제의 `.ino`를 업로드합니다.

각 예제에서 `sketch.js`는 화면과 입력, `.ino`는 센서와 출력을 담당합니다. `index.html`은 p5.js, [p5.serial2.js](lib/p5.serial2.js), `sketch.js`를 차례로 불러옵니다. 제공된 HTML은 p5.js를 CDN에서 가져오므로 처음 열 때 인터넷 연결이 필요합니다.

## Arduino에서 보내고 p5.js에서 읽기

[05 예제](examples/05_easy_sensor)의 `loop()`에서 보낼 줄 하나를 선택하세요. 예를 들어 아래 한 줄은 숫자, 한 글자, 문장을 순서대로 보냅니다.

```cpp
sendData(analogRead(A0), 'A', "조도 센서");
```

p5.js에서는 `setup()`에서 줄이 도착할 때마다 값을 갱신하도록 등록합니다. `draw()`가 잠시 멈춰도 다음 프레임에서 최근 값을 읽습니다.

```js
// setup()에서 createSerial() 다음에 한 번 등록
serial.on('line', () => serial.updateDatas());

// draw()에서 읽기
const sensor = Number(serial.readDatas(1));
const letter = serial.readDatas(2);
const message = serial.readDatas(3);
```

| 읽는 코드 | 쓰임 |
|---|---|
| `serial.updateDatas()` | 다음 완성된 한 줄을 선택하고 현재 값의 개수를 반환합니다. 첫 수신 전에는 0입니다. |
| `serial.readDatas(1)` | 선택한 줄의 첫 값을 **문자열**로 가져옵니다. `"007"`처럼 앞자리 0을 보존합니다. |
| `Number(serial.readDatas(1))` | p5.js에서 계산에 쓸 숫자로 바꿉니다. `"007"`은 7, 빈 문자열은 0입니다. |
| `serial.readDatas(2)`, `serial.readDatas(3)` | 두 번째와 세 번째 값입니다. 해당 순번이 없으면 빈 문자열입니다. |

`line` 콜백이 한 줄을 선택하면 `draw()`에서 여러 순번을 반복해 읽어도 같은 줄의 값입니다. 값의 개수도 필요하면 05 예제처럼 콜백에서 `updateDatas()`의 반환값을 저장하세요. 다음 줄이 아직 도착하지 않으면 마지막 값을 유지합니다. 다음 줄의 값이 세 개에서 한 개로 줄면 2번과 3번은 빈 문자열이 됩니다.

## p5.js에서 보내고 Arduino에서 읽기

[03 LED 밝기 예제](examples/03_led_control)는 마우스 X 위치를 0~255로 바꿔 `serial.sendData(ledValue)`로 보냅니다. Uno의 D9에서 220Ω 저항과 LED를 거쳐 GND로 연결합니다. LED의 양극이 D9 쪽을 향하도록 연결하세요.

밝기를 **0~255 정수**로 보내는 스케치라면 예제 `.ino`의 `loop()`를 다음처럼 쓸 수 있습니다. 통신 함수는 같은 파일 아래쪽에 있습니다.

```cpp
void loop() {
  updateDatas();
  int brightness = readDatas(1).toInt();
  analogWrite(9, brightness);
}
```

Arduino의 `readDatas(순번)`은 `String`을 반환합니다. 정수는 `.toInt()`, 소수는 `.toFloat()`로 변환하고 키 이름과 문장은 그대로 사용하세요. 03의 전체 코드는 소수도 받아 LED의 출력 범위를 0~255로 제한합니다.

## 예제 6개

| 예제 | Arduino → p5.js | p5.js → Arduino | 준비와 확인 |
|---|---|---|---|
| [01 센서 하나](examples/01_read_sensor) | 1번 A0 | — | 가변저항을 돌리면 원의 크기가 바뀝니다. |
| [02 센서 세 개](examples/02_multi_values) | 1번 A0, 2번 A1, 3번 버튼 | — | 가변저항 2개와 D2–GND 버튼. 막대 두 개의 길이와 원의 색이 바뀝니다. |
| [03 LED 밝기](examples/03_led_control) | — | 1번 밝기 | D9에 저항과 LED. 마우스를 좌우로 움직이거나 드래그하면 밝기가 바뀝니다. |
| [04 양방향](examples/04_two_way) | 1번 A0, 2번 버튼 | 1번 켜짐 1 / 꺼짐 0 | A0 가변저항과 D2–GND 버튼으로 공을 움직이고 색을 바꿉니다. 캔버스를 클릭하면 내장 LED가 켜지거나 꺼집니다. |
| [05 값 개수와 자료형](examples/05_easy_sensor) | 1번 A0, 선택한 줄에 따라 2번 문자, 3번 문장 | — | A0 가변저항. `.ino`에서 `sendData` 한 줄을 선택하면 화면에 받은 개수와 값이 표시됩니다. |
| [06 좌표·키·센서](examples/06_easy_two_way) | 1번 A0, 2번 센서 이름 | 1번 클릭 X, 2번 클릭 Y, 3번 키 | A0 가변저항과 D9 LED. 클릭한 X로 밝기를 바꾸고 `a`를 누르는 동안 내장 LED를 켭니다. 키를 떼면 3번이 비워집니다. |

06은 클릭과 키 입력 모두 `serial.sendData(clickX, clickY, pressedKey)`로 보냅니다. 키가 바뀌어도 좌표의 순번은 같습니다. 각 예제는 **같은 폴더의 `.ino`와 `sketch.js`를 한 쌍**으로 사용하세요.

## 내 스케치에서 사용하기

- **로컬 또는 p5.js Web Editor**에서 p5.js 2.x 스케치를 만들고 [p5.serial2.js](lib/p5.serial2.js)를 같은 폴더에 넣습니다. `index.html`은 아래 순서로 구성합니다. Web Editor의 미리보기에서 시리얼 권한이 제한되면 실행 화면을 별도 창에서 여세요.
- **Arduino**는 지금 만들려는 작업과 비슷한 예제의 `.ino`를 복사해 시작합니다. `setup()`에서 `Serial.begin(9600)`, `loop()`에서 읽기와 출력을 작성하세요. 수신하는 값의 개수나 형식을 바꾸면 파일 아래의 `validPacket()` 조건도 맞춥니다.

```html
<script src="https://cdn.jsdelivr.net/npm/p5@2.0.0/lib/p5.min.js"></script>
<script src="p5.serial2.js"></script>
<script src="sketch.js"></script>
```

Web Editor에서 파일을 업로드하지 않고 쓰려면 위 HTML의 두 번째 줄을 다음 CDN 주소로 바꾸세요.

```html
<script src="https://cdn.jsdelivr.net/gh/kisoon/p5js2Serial@main/lib/p5.serial2.js"></script>
```

아래는 01번 Arduino 코드와 짝지어 쓸 수 있는 완전한 `sketch.js`입니다.

```js
let serial;

function setup() {
  createCanvas(400, 300);
  serial = createSerial();
  createSerialButton(serial);
  serial.on('line', () => serial.updateDatas());
}

function draw() {
  const sensor = Number(serial.readDatas(1));
  background(240);
  circle(width / 2, height / 2, map(sensor, 0, 1023, 10, 200));
}
```

## 통신 규칙과 추가 API

- 한 줄이 한 메시지이며 쉼표가 값을 구분합니다. 양쪽의 `sendData()`는 텍스트 안에 들어간 쉼표·역슬래시·줄바꿈을 자동으로 처리합니다. 0, 빈 문자열, 한글도 전송할 수 있습니다. NUL 문자는 전송 형식에서 제외합니다.
- Arduino 수신 예제는 줄 끝을 제외하고 최대 160바이트, 최대 8개 필드를 처리합니다. 실제 예제는 그 안에서 용도에 맞는 형식을 받습니다. 예를 들어 06은 숫자 좌표 2개와 키 문자열 1개를 받습니다.
- 모든 예제의 기본 통신 속도는 **9600 baud**입니다. 속도를 바꿀 때는 p5.js의 `createSerial(115200)`과 Arduino의 `Serial.begin(115200)`처럼 양쪽을 맞춥니다.

| p5.js API | 용도 |
|---|---|
| `createSerialButton(serial)`, `serial.isOpen()` | 연결·해제 버튼을 만들거나 현재 연결 상태를 확인합니다. |
| `serial.open()`, `serial.autoConnect()`, `serial.close()` | 버튼 클릭으로 포트를 선택하거나, 권한이 있는 포트로 연결을 시도하거나, 연결을 종료합니다. |
| `serial.readDatas()` | 다음 한 줄 전체를 문자열 배열로 꺼냅니다. 완성된 줄이 없으면 `null`입니다. |
| `serial.readDatas('int', 'char', 'string')` | 다음 한 줄을 꺼내 지정한 위치의 자료형을 검사·변환합니다. |
| `serial.readData(2, 'number')` | 정확히 숫자 두 개가 들어온 한 줄을 꺼냅니다. |
| `serial.lastLine()`, `serial.lastNumbers()` | 가장 최근에 도착한 줄을 다시 확인합니다. |
| `serial.on('error', handler)` | 통신 또는 메시지 형식 오류를 확인합니다. |

`updateDatas()`, 인수가 없는 `readDatas()`, 자료형을 지정하는 `readDatas(...)`, `readLine()`은 같은 수신 버퍼에서 다음 줄을 꺼냅니다. 한 줄을 여러 곳에 활용할 때는 한 번 갱신한 다음 `readDatas(1)`, `readDatas(2)`로 꺼내세요. p5.js의 `sendData()`가 반환하는 `Promise<boolean>`은 브라우저 전송 결과를 알려줍니다. 보드에서 실행한 결과가 필요하면 Arduino에서 응답 값을 보내세요.

## 연결이 잘 되지 않을 때

| 증상 | 확인할 곳 |
|---|---|
| 연결 버튼이 비활성 상태 | Web Serial을 지원하는 데스크톱 브라우저에서 HTTPS 또는 localhost로 엽니다. |
| 포트가 없거나 이미 사용 중 | USB 케이블, 선택한 보드·포트, Arduino 시리얼 모니터·플로터와 다른 탭의 연결을 확인합니다. |
| 숫자나 글자가 깨짐 | 양쪽 baud rate, `sendData` 인수 순서, 보내는 쪽의 줄바꿈을 확인합니다. |
| 화면은 뜨지만 LED가 반응하지 않음 | 같은 예제의 두 파일인지, 내장 LED와 D9 중 어느 쪽을 제어하는지, LED 극성과 저항을 확인합니다. |
| 업로드가 안 됨 | 브라우저에서 **연결 끊기**를 누른 뒤 Arduino IDE에서 다시 업로드합니다. |

## 개발 검증

저장소 최상위에서 Node.js 18 이상과 C++11 컴파일러로 실행합니다.

```sh
node --test tests/*.test.cjs
g++ -std=c++11 -Wall -Wextra -Werror tests/standalone-examples.cpp -o /tmp/p5-examples && /tmp/p5-examples
g++ -std=c++11 -Wall -Wextra -Werror -Itests/arduino-mock -Iarduino/P5Serial2/src tests/arduino-data.cpp -o /tmp/p5-helper && /tmp/p5-helper
```

C++ 테스트는 모의 Arduino 코어로 여섯 단일 파일 예제와 [선택형 Arduino 라이브러리](arduino/P5Serial2)를 검사합니다. 라이선스는 [MIT](LICENSE)입니다.
