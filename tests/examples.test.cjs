// Checks that every Arduino example carries the same communication code,
// so a student can start a new sketch by copying any one of them.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const examplesDir = path.join(__dirname, '..', 'examples');
const examples = fs.readdirSync(examplesDir).filter((name) => /^\d\d_/.test(name)).sort();
const DECLS = '// ── 통신 함수 선언 ·';
const COMM = '// ── 통신 함수 ·';

function sections(name) {
  const source = fs.readFileSync(path.join(examplesDir, name, `${name}.ino`), 'utf8');
  const declStart = source.indexOf(DECLS);
  const declEnd = source.indexOf('\n\n', declStart);
  const commStart = source.indexOf(COMM);
  assert.ok(declStart >= 0 && commStart > declEnd, `${name}.ino: 통신 함수 선언과 통신 함수 구역이 필요합니다`);
  return {
    decls: source.slice(declStart, declEnd),
    comm: source.slice(commStart),
    sketch: source.slice(0, declStart) + source.slice(declEnd, commStart),
  };
}

test('six examples, each with index.html, sketch.js and a same-named .ino', () => {
  assert.equal(examples.length, 6);
  for (const name of examples) {
    for (const file of ['index.html', 'sketch.js', `${name}.ino`]) {
      assert.ok(fs.existsSync(path.join(examplesDir, name, file)), `${name}/${file}`);
    }
  }
});

test('all Arduino examples share identical communication code', () => {
  const [first, ...rest] = examples.map(sections);
  for (const [i, other] of rest.entries()) {
    assert.equal(other.decls, first.decls, `${examples[i + 1]} 선언부가 다릅니다`);
    assert.equal(other.comm, first.comm, `${examples[i + 1]} 통신 함수가 다릅니다`);
  }
});

test('student-facing Arduino code stays free of communication internals', () => {
  for (const name of examples) {
    const { sketch } = sections(name);
    assert.doesNotMatch(sketch, /Serial\.(print|read|available)|validPacket|p5Values/, name);
    assert.match(sketch, /Serial\.begin\(9600\)/, name);
  }
});

test('index.html loads p5.js, the library and the sketch in order', () => {
  for (const name of examples) {
    const html = fs.readFileSync(path.join(examplesDir, name, 'index.html'), 'utf8');
    const order = ['p5@2', '../../lib/p5.serial2.js', 'sketch.js'].map((s) => html.indexOf(s));
    assert.ok(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])), name);
  }
});
