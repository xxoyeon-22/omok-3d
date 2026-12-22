import test from 'node:test'
import assert from 'node:assert/strict'
import { Room, Lobby, TURN_MS } from '../src/match.js'

function pair({ drop = () => false } = {}) {
  let t = 1e6; const q = [], rooms = {}
  const mk = (id, host, extra = {}) => (rooms[id] = new Room({ id, name: id, host, rule: 'renju', now: () => t, random: () => 0, onChange() {}, send: (m) => { if (!drop(m)) q.push(JSON.stringify(m)) }, ...extra }))
  const flush = () => { while (q.length) { const m = JSON.parse(q.shift()); for (const r of Object.values(rooms)) r.receive(m) } }
  const step = (ms) => { for (let i = 0; i < ms; i += 1000) { t += 1000; for (const r of Object.values(rooms)) r.tick(); flush() } }
  const a = mk('a', true), b = mk('b', false); step(3000)
  return { a, b, mk, flush, step, rooms, adv: (ms) => (t += ms) }
}
const same = (a, b) => { assert.deepEqual(a.moves, b.moves); assert.deepEqual(a.result, b.result); assert.equal(a.g, b.g) }

test('시작·착수·승리·재대국 색 교대', () => {
  const { a, b, flush } = pair()
  assert.equal(a.g, 1); assert.equal(a.myColor, 1); assert.equal(b.myColor, 2)
  assert.equal(b.play(0), false)
  for (let i = 0; i < 5; i++) { assert.ok(a.play(i)); flush(); if (i < 4) { assert.ok(b.play(30 + i)); flush() } }
  assert.equal(b.result.winner, 1); same(a, b)
  b.rematch(); flush(); assert.equal(a.g, 1); a.rematch(); flush()
  assert.equal(a.g, 2); assert.equal(b.g, 2); assert.equal(b.myColor, 1); assert.equal(a.moves.length, 0); same(a, b)
})
test('메시지 40% 유실돼도 맞춰짐', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const { a, b, step } = pair({ drop: () => rnd() < 0.4 }); step(20000)
  for (let i = 0; i < 5; i++) { assert.ok(a.play(i)); step(20000); if (i < 4) { assert.ok(b.play(30 + i)); step(20000) } }
  assert.equal(b.result.winner, 1); same(a, b)
})
test('시간 초과, 거짓 승리 주장 무시', () => {
  const { a, b, step } = pair()
  b.receive({ t: 'st', from: 'a', host: true, rule: 'renju', guest: 'b', g: 1, black: 'a', moves: [], end: { type: 'resign', loser: 'b' } })
  a.receive({ t: 'st', from: 'b', host: false, g: 1, moves: [], end: { type: 'time', loser: 'a' } })
  assert.equal(a.result, null); assert.equal(b.result, null)
  step(TURN_MS + 1000)
  assert.deepEqual(a.result, { winner: 2, type: 'time' }); same(a, b)
})
test('상대가 끊긴 채 시간 초과면 승리, 돌아와도 결과 일치', () => {
  const p = pair(); const { a, b, step, rooms } = p
  delete rooms.a; step(TURN_MS + 12000)
  assert.equal(b.result.winner, 2); assert.equal(b.connected, false)
  rooms.a = a; step(4000); same(a, b)
})
test('기권·나가기·세 번째 손님', () => {
  const { a, b, mk, step, flush } = pair()
  const c = mk('c', false); step(4000)
  assert.ok(c.full); assert.equal(a.peer.id, 'b')
  a.resign(); flush(); assert.equal(b.result.type, 'resign'); assert.equal(b.result.winner, 2)
  b.leave(); flush(); assert.ok(a.gone); same(a, b)
})
test('자리를 비웠다 돌아와도 이미 둔 상대를 시간패시키지 않음', () => {
  for (const reload of [false, true]) {
    const { a, b, mk, step, flush, rooms } = pair()
    a.play(112); flush(); const saved = JSON.parse(JSON.stringify(a.snapshot()))
    delete rooms.a; step(20000); b.play(113); step(20000)
    for (const o of [saved, a]) { o.turnStart -= 60000; o.heard -= 60000 }
    a.peerSeen -= 60000
    const a2 = reload ? mk('a', true, { saved }) : (rooms.a = a)
    a2.tick(); flush(); step(3000)
    assert.equal(b.result, null); same(a2, b)
  }
})
test('새로고침 후 이어두기', () => {
  const { a, b, mk, step, flush } = pair(); a.play(112); flush()
  const saved = JSON.parse(JSON.stringify(b.snapshot()))
  const b2 = mk('b', false, { saved }); step(4000)
  assert.ok(b2.play(113)); flush(); same(a, b2)
})
test('로비: 여럿이 와도 둘씩, 룰 섞이지 않음', () => {
  let t = 1e6, n = 0; const q = [], got = {}, L = {}
  const add = (id, rule) => { L[id] = new Lobby({ id, now: () => t, newRoom: () => 'room' + n++, send: (r, m) => q.push([r, m]), onMatch: (i) => { assert.ok(!got[id]); got[id] = i } }); L[id].seek(rule) }
  const run = (s) => { for (let i = 0; i < s; i++) { t += 1000; Object.values(L).forEach((l) => l.tick()); while (q.length) { const [r, m] = q.shift(); Object.values(L).forEach((l) => l.receive(r, m)) } } }
  for (const id of 'abcdef') add(id, 'renju'); add('x', 'normal')
  run(60)
  assert.equal(Object.keys(got).length, 6); assert.ok(!got.x)
  for (const id of 'abcdef') { const o = got[got[id].expect]; assert.equal(o.expect, id); assert.equal(o.room, got[id].room); assert.notEqual(o.host, got[id].host) }
})
