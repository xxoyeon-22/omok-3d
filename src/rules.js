// 오목 룰 엔진. 좌표는 0..224 인덱스(y*15+x), 돌은 1=흑 2=백.
export const N = 15
export const BLACK = 1
export const WHITE = 2
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]]

// 룰별로, 색마다 무엇이 금지인지 / 장목(6목 이상)이 승리인지
export const RULES = {
  renju: {
    name: '렌주룰',
    ban: { 1: { three: true, four: true, over: true }, 2: {} },
    overWins: { 1: false, 2: true },
  },
  normal: {
    name: '일반룰',
    ban: { 1: { three: true }, 2: { three: true } },
    overWins: { 1: false, 2: false },
  },
}

export const idx = (x, y) => y * N + x
export const colorAt = (n) => (n % 2 === 0 ? BLACK : WHITE)

// p를 지나는 한 줄. 판 밖은 -1.
function reader(b, p, [dx, dy]) {
  const px = p % N, py = (p / N) | 0
  const at = (k) => {
    const x = px + dx * k, y = py + dy * k
    return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x
  }
  return { at, get: (k) => { const i = at(k); return i < 0 ? -1 : b[i] } }
}

function run(line, c) {
  let lo = 0, hi = 0
  while (line.get(lo - 1) === c) lo--
  while (line.get(hi + 1) === c) hi++
  return { lo, hi, len: hi - lo + 1 }
}

// 이 방향에서 "한 수 더 두면 정확히 5목"이 되는 서로 다른 4의 개수
function foursIn(line, c) {
  const seen = new Set()
  for (let s = -4; s <= 0; s++) {
    if (line.get(s - 1) === c || line.get(s + 5) === c) continue // 장목이 됨
    let empty = null, ok = true
    for (let k = s; k < s + 5; k++) {
      const v = line.get(k)
      if (v === c) continue
      if (v === 0 && empty === null) empty = k
      else { ok = false; break }
    }
    if (!ok || empty === null) continue
    const stones = []
    for (let k = s; k < s + 5; k++) if (k !== empty) stones.push(k)
    seen.add(stones.join())
  }
  return seen.size
}

// 열린 3: 금수가 아닌 한 수로 열린 4를 만들 수 있는 3
function openThree(b, line, c, ruleKey) {
  for (let s = -3; s <= 0; s++) {
    // s..s+3 이 열린 4가 되고, 양 끝 어느 쪽에 둬도 정확히 5목이어야 함
    if (line.get(s - 1) !== 0 || line.get(s + 4) !== 0) continue
    if (line.get(s - 2) === c || line.get(s + 5) === c) continue
    let empty = null, ok = true
    for (let k = s; k < s + 4; k++) {
      const v = line.get(k)
      if (v === c) continue
      if (v === 0 && empty === null) empty = k
      else { ok = false; break }
    }
    if (!ok || empty === null) continue
    if (!forbidden(b, line.at(empty), c, ruleKey)) return true
  }
  return false
}

/** 금수면 'over' | 'four' | 'three', 아니면 null. p는 빈칸이어야 함. */
export function forbidden(b, p, c, ruleKey) {
  const ban = RULES[ruleKey].ban[c]
  if (!ban.three && !ban.four && !ban.over) return null
  b[p] = c
  try {
    const lines = DIRS.map((d) => reader(b, p, d))
    const lens = lines.map((l) => run(l, c).len)
    if (lens.includes(5)) return null // 5목이 항상 우선
    if (ban.over && lens.some((n) => n > 5)) return 'over'
    if (ban.four && lines.reduce((n, l) => n + foursIn(l, c), 0) >= 2) return 'four'
    if (ban.three) {
      let threes = 0
      for (const l of lines) if (openThree(b, l, c, ruleKey) && ++threes >= 2) return 'three'
    }
    return null
  } finally {
    b[p] = 0
  }
}

/** p에 막 놓인 돌로 이겼으면 이긴 돌들의 인덱스, 아니면 null */
export function winLine(b, p, ruleKey) {
  const c = b[p]
  for (const d of DIRS) {
    const line = reader(b, p, d)
    const r = run(line, c)
    if (r.len === 5 || (r.len > 5 && RULES[ruleKey].overWins[c])) {
      const out = []
      for (let k = r.lo; k <= r.hi; k++) out.push(line.at(k))
      return out
    }
  }
  return null
}

export function forbiddenPoints(b, c, ruleKey) {
  const out = []
  for (let p = 0; p < N * N; p++) if (!b[p] && forbidden(b, p, c, ruleKey)) out.push(p)
  return out
}

/** 수순을 처음부터 검증하며 재생. 불법 수순이면 null. */
export function replay(moves, ruleKey) {
  if (!Array.isArray(moves) || moves.length > N * N) return null
  const b = new Uint8Array(N * N)
  let line = null
  for (let i = 0; i < moves.length; i++) {
    const p = moves[i], c = colorAt(i)
    if (line || !Number.isInteger(p) || p < 0 || p >= N * N || b[p]) return null
    if (forbidden(b, p, c, ruleKey)) return null
    b[p] = c
    line = winLine(b, p, ruleKey)
  }
  const winner = line ? colorAt(moves.length - 1) : 0
  return { board: b, winner, line, draw: !winner && moves.length === N * N }
}
