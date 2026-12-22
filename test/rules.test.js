import test from 'node:test'
import assert from 'node:assert/strict'
import { N, forbidden, winLine, replay, forbiddenPoints } from '../src/rules.js'

// X=흑 O=백 .=빈칸 *=둘 자리
function setup(rows, at = [2, 2]) {
  const b = new Uint8Array(N * N); let p = -1
  rows.forEach((r, j) => [...r].forEach((ch, i) => {
    const k = (at[1] + j) * N + at[0] + i
    if (ch === 'X') b[k] = 1; if (ch === 'O') b[k] = 2; if (ch === '*') p = k
  }))
  return { b, p }
}
const f = (rows, c, rule, at) => { const { b, p } = setup(rows, at); return forbidden(b, p, c, rule) }
const cross = ['.......', '...*XX.', '...X...', '...X...', '.......']
const swap = (rows) => rows.map((r) => r.replace(/[XO]/g, (c) => (c === 'X' ? 'O' : 'X')))

test('쌍삼: 렌주 흑만, 일반 흑백 모두', () => {
  assert.equal(f(cross, 1, 'renju'), 'three')
  assert.equal(f(swap(cross), 2, 'renju'), null)
  assert.equal(f(cross, 1, 'normal'), 'three')
  assert.equal(f(swap(cross), 2, 'normal'), 'three')
})
test('한쪽 막힌 3은 쌍삼 아님', () => {
  assert.equal(f(['.......', '...*XXO', '...X...', '...X...', '.......'], 1, 'renju'), null)
})
test('띈 3도 3', () => {
  assert.equal(f(['........', '..*X.X..', '..X.....', '..X.....', '........'], 1, 'renju'), 'three')
})
test('판 끝에 붙어 열린 4가 안 되면 3 아님', () => {
  // 세로 3이 위쪽 끝에 붙음
  assert.equal(f(['.*XX..', '.X....', '.X....', '......'], 1, 'renju', [3, 0]), null)
})
test('쌍사: 렌주만 금지', () => {
  const r = ['*XXX.', 'X....', 'X....', 'X....', '.....']
  assert.equal(f(r, 1, 'renju'), 'four')
  assert.equal(f(r, 1, 'normal'), null)
  assert.equal(f(swap(r), 2, 'renju'), null)
})
test('한 줄 쌍사 X.X*X.X / XX.*X.XX', () => {
  assert.equal(f(['X.X*X.X'], 1, 'renju'), 'four')
  assert.equal(f(['XX.*X.XX'], 1, 'renju'), 'four')
})
test('열린 4는 4 하나', () => assert.equal(f(['..XX*X..'], 1, 'renju'), null))
test('43은 허용', () => {
  assert.equal(f(['OXXX*..', '....X..', '....X..', '.......'], 1, 'renju'), null)
})
test('장목: 렌주 흑 금지, 백 승리 / 일반은 놓을 수 있지만 승리 아님', () => {
  assert.equal(f(['XXX*XX'], 1, 'renju'), 'over')
  assert.equal(f(['XXX*XX'], 1, 'normal'), null)
  for (const [c, rule, win] of [[2, 'renju', true], [1, 'normal', false], [2, 'normal', false]]) {
    const { b, p } = setup([c === 1 ? 'XXX*XX' : 'OOO*OO']); b[p] = c
    assert.equal(!!winLine(b, p, rule), win)
  }
})
test('5목이 금수보다 우선', () => {
  assert.equal(f(['*XXXX', 'X....', 'X....', 'X....', 'X....', 'X....'], 1, 'renju'), null)
})
test('열린 4 자리가 금수면 가짜 3 (재귀)', () => {
  const b = new Uint8Array(N * N), at = (x, y) => y * N + x
  // (5,6)에 두면 가로 3 + 세로 3
  for (const [x, y] of [[6, 6], [7, 6], [5, 7], [5, 8]]) b[at(x, y)] = 1
  assert.equal(forbidden(b, at(5, 6), 1, 'renju'), 'three')
  // 가로를 열린 4로 만드는 (4,6)·(8,6)을 장목 금수로 만들면 가로는 3이 아니게 됨
  for (const x of [4, 8]) for (const y of [3, 4, 5, 7, 8]) b[at(x, y)] = 1
  assert.equal(forbidden(b, at(4, 6), 1, 'renju'), 'over')
  assert.equal(forbidden(b, at(8, 6), 1, 'renju'), 'over')
  assert.equal(forbidden(b, at(5, 6), 1, 'renju'), null)
})
test('replay: 승리·불법 수 판정, 판 원상 복구', () => {
  const w = replay([0, 15, 1, 16, 2, 17, 3, 18, 4], 'renju')
  assert.equal(w.winner, 1); assert.equal(w.line.length, 5)
  assert.equal(replay([0, 0], 'renju'), null)
  assert.equal(replay([0, 15, 1, 16, 2, 17, 3, 18, 4, 19], 'renju'), null)
  assert.equal(replay([-1], 'normal'), null)
  const { b } = setup(cross); const before = b.slice()
  forbiddenPoints(b, 1, 'renju'); assert.deepEqual(b, before)
})
