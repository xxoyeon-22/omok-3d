// 첫 화면에서 혼자 돌아가는 시범 대국용 간단한 수 고르기
import { N, colorAt, forbidden, replay } from './rules.js'
const D = [[1, 0], [0, 1], [1, 1], [1, -1]]
const V = [0, 1, 12, 90, 900, 50000]

function score(b, p, c) {
  const x = p % N, y = (p / N) | 0
  let s = 0
  for (const [dx, dy] of D) for (let o = -4; o <= 0; o++) {
    let n = 1
    for (let k = o; k < o + 5; k++) {
      if (!k) continue
      const i = x + dx * k, j = y + dy * k
      const v = i < 0 || j < 0 || i >= N || j >= N ? -1 : b[j * N + i]
      if (v === c) n++
      else if (v !== 0) { n = 0; break }
    }
    s += V[n]
  }
  return s
}
export function demoMove(moves) {
  if (!moves.length) return 112
  const { board: b } = replay(moves, 'renju'), c = colorAt(moves.length)
  let best = null, bs = -1
  for (let p = 0; p < N * N; p++) {
    if (b[p] || forbidden(b, p, c, 'renju')) continue
    const s = (score(b, p, c) * 1.15 + score(b, p, 3 - c)) * (0.8 + Math.random() * 0.3)
    if (s > bs) { bs = s; best = p }
  }
  return best
}
