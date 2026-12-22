import { RULES, BLACK, colorAt, replay, forbidden, forbiddenPoints } from './rules.js'
import { Room, Lobby, TURN_MS, cleanName } from './match.js'
import { Net, rand, ticker } from './net.js'
import { Scene } from './scene.js'
import { demoMove } from './demo.js'

const $ = (id) => document.getElementById(id)
const store = (s) => ({
  get: (k) => { try { return JSON.parse(s.getItem('omok:' + k)) } catch { return null } },
  set: (k, v) => { try { v == null ? s.removeItem('omok:' + k) : s.setItem('omok:' + k, JSON.stringify(v)) } catch {} },
})
const local = store(localStorage), session = store(sessionStorage)

let me = rand(12)
let room = null, roomTopic = null, roomKind = null // 'quick' | 'invite'
let solo = null // 한 화면 대국 { rule, moves }
let demo = []
let ghost = null, dismissed = null, matchedAt = 0
let sound = local.get('sound') ?? true

// ---------- 소리 ----------
let ac
addEventListener('pointerdown', () => { ac ??= new AudioContext(); ac.resume() })
function clack() {
  if (!sound || !ac || document.body.dataset.screen !== 'game') return
  const t = ac.currentTime
  for (const [f, d, v] of [[1900, 0.035, 0.3], [620, 0.08, 0.38], [240, 0.11, 0.25]]) {
    const o = ac.createOscillator(), g = ac.createGain()
    o.type = 'triangle'; o.frequency.setValueAtTime(f * (0.95 + Math.random() * 0.1), t)
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d)
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d)
  }
}

// ---------- 장면 ----------
const scene = new Scene($('stage'), { onPick: pick, onHover: hover, onLand: clack })
if (import.meta.env.DEV) window.__scene = scene

function show(screen) {
  document.body.dataset.screen = screen
  scene.setIdle(screen !== 'game')
  layout()
  scene.setView(scene.top && screen === 'game')
}
function layout() {
  const s = document.body.dataset.screen, narrow = innerWidth < 760
  if (s === 'game') scene.setInset(narrow ? { left: 0, right: 0, top: 110, bottom: 76 } : { left: 220, right: 150, top: 50, bottom: 10 })
  else if (narrow) scene.setInset({ left: 0, right: 0, top: 0, bottom: Math.min($(s).offsetHeight - 60, innerHeight * 0.66) })
  else scene.setInset({ left: 400, right: 0, top: 0, bottom: 0 })
}
addEventListener('resize', layout)

let toastT
function toast(text) {
  $('toast').textContent = text
  $('toast').classList.add('show')
  clearTimeout(toastT)
  toastT = setTimeout(() => $('toast').classList.remove('show'), 2600)
}

// ---------- 현재 대국 ----------
function game() {
  if (room?.g) return { rule: room.rule, moves: room.moves, result: room.result, canPlay: room.myTurn }
  if (solo) {
    const r = replay(solo.moves, solo.rule)
    const result = r.winner ? { winner: r.winner, type: 'five', line: r.line } : r.draw ? { winner: 0, type: 'draw' } : null
    return { ...solo, result, canPlay: !result }
  }
  return null
}

const WHY = { three: '3·3 금수 자리예요', four: '4·4 금수 자리예요', over: '6목이 되는 금수 자리예요' }
function pick(p, touch) {
  const g = game()
  if (!g || g.result) return
  if (!g.canPlay) return toast('상대 차례예요')
  const { board } = replay(g.moves, g.rule), c = colorAt(g.moves.length)
  if (board[p]) return
  const why = forbidden(board, p, c, g.rule)
  if (why) return toast(WHY[why])
  if (touch && ghost !== p) { // 터치는 한 번 더 눌러 확정해서 오터치를 막는다
    ghost = p
    scene.setGhost(p, c, true)
    return status()
  }
  ghost = null; scene.setGhost(null)
  if (solo) { solo.moves = [...solo.moves, p]; render() } else room.play(p)
}
function hover(p) {
  const g = game()
  let ok = p != null && g?.canPlay
  if (ok) {
    const { board } = replay(g.moves, g.rule)
    ok = !board[p] && !forbidden(board, p, colorAt(g.moves.length), g.rule)
  }
  ghost = null
  scene.setGhost(ok ? p : null, g ? colorAt(g.moves.length) : 1)
  $('stage').style.cursor = ok ? 'pointer' : ''
}

// ---------- 그리기 ----------
let drawn = ''
function render() {
  const g = game()
  if (!g) return
  if (document.body.dataset.screen !== 'game') show('game')
  const key = JSON.stringify([room?.g, g.moves, g.result, g.canPlay])
  if (key !== drawn) {
    drawn = key
    ghost = null; scene.setGhost(null)
    scene.setMoves(g.moves, { line: g.result?.line })
    const c = colorAt(g.moves.length)
    scene.setMarks(g.canPlay ? forbiddenPoints(replay(g.moves, g.rule).board, c, g.rule) : [])
  }
  $('undo').hidden = !solo
  $('undo').disabled = !solo?.moves.length
  $('resign').hidden = !!solo || !!g.result
  plates(g); status(); over(g)
}

function plates(g) {
  const turn = g.result ? 0 : colorAt(g.moves.length)
  const rows = room
    ? [{ c: 3 - room.myColor, name: room.peer.name, bad: room.gone ? '나갔어요' : room.connected ? '' : '연결이 끊겼어요' }, { c: room.myColor, name: room.name, tag: '나' }]
    : [{ c: 1, name: '흑' }, { c: 2, name: '백' }]
  rows.forEach((r, i) => {
    const el = $('p' + (i + 1)), on = turn === r.c
    el.classList.toggle('on', on || (!!g.result && g.result.winner === r.c))
    el.querySelector('.dot').className = 'dot c' + r.c
    el.querySelector('b').textContent = r.name
    const sm = el.querySelector('small')
    sm.textContent = r.bad || (room ? [r.tag, r.c === BLACK ? '흑 (선)' : '백'].filter(Boolean).join(' · ') : r.c === BLACK ? '먼저 둬요' : '')
    sm.classList.toggle('bad', !!r.bad)
    const left = on && room ? room.left : null
    el.querySelector('time').textContent = left == null ? '' : Math.ceil(left / 1000)
    el.querySelector('.bar').style.transform = `scaleX(${left == null ? (on ? 1 : 0) : left / TURN_MS})`
    el.classList.toggle('hurry', left != null && left <= 10000)
  })
}

function status() {
  const g = game()
  if (!g) return
  let t = RULES[g.rule].name
  if (!g.result) {
    if (ghost != null) t = '한 번 더 누르면 놓아요'
    else if (room) t += g.canPlay ? ' · 내 차례예요' : ' · 상대가 생각 중이에요'
    else t += ` · ${colorAt(g.moves.length) === BLACK ? '흑' : '백'} 차례`
  }
  $('status').textContent = t
}

let overT, overKey = null
function over(g) {
  const key = g.result ? `${room?.g ?? 's'}:${g.moves.length}` : null
  if (!key) { overKey = dismissed = null; clearTimeout(overT); $('over').hidden = true; return }
  if (room) {
    const won = g.result.winner === room.myColor
    $('overTitle').textContent = !g.result.winner ? '비겼어요' : won ? '이겼어요' : '졌어요'
    const reason = {
      five: '다섯 개를 이었어요', draw: '판이 가득 찼어요',
      resign: won ? '상대가 기권했어요' : '기권했어요',
      time: won ? '상대의 시간이 다 됐어요' : '시간이 다 됐어요',
      left: '상대가 나갔어요',
    }[g.result.type]
    $('overText').textContent = room.gone ? (g.result.type === 'left' ? reason : reason + '. 상대는 나갔어요') : room.peerAgain && !room.again ? '상대가 한 판 더 하자고 해요' : reason
    $('again').textContent = room.gone ? '새 상대 찾기' : room.again ? '상대를 기다리는 중' : '한 판 더'
    $('again').disabled = room.again && !room.gone
  } else {
    $('overTitle').textContent = !g.result.winner ? '비겼어요' : g.result.winner === 1 ? '흑이 이겼어요' : '백이 이겼어요'
    $('overText').textContent = g.result.winner ? '다섯 개를 이었어요' : '판이 가득 찼어요'
    $('again').textContent = '한 판 더'; $('again').disabled = false
  }
  if (room?.peerAgain && !room.again) dismissed = null
  if (key !== overKey) {
    overKey = key; clearTimeout(overT)
    overT = setTimeout(() => { $('over').hidden = false }, g.result.line ? 1700 : 300)
  } else if (dismissed === key) $('over').hidden = true
  else if (room?.peerAgain) $('over').hidden = false
}

// ---------- 온라인 ----------
let online = false
const net = new Net((ok) => { online = ok; if (ok) room?.broadcast() })
const lobby = new Lobby({
  id: me,
  send: (rule, m) => net.pub('lobby/' + rule, m),
  newRoom: () => rand(12),
  onCount: () => {
    for (const el of document.querySelectorAll('[data-wait]')) {
      const n = lobby.count(el.dataset.wait)
      el.textContent = n ? `${n}명 기다리는 중` : ''
    }
  },
  onMatch: (m) => { matchedAt = Date.now(); enter({ ...m, code: m.room, kind: 'quick' }) },
})
for (const r of Object.keys(RULES)) net.sub('lobby/' + r, (m) => lobby.receive(r, m))

function enter({ code, host, rule, expect = null, kind, saved }) {
  roomKind = kind
  roomTopic = 'room/' + code
  // Room 생성자가 바로 send를 부르므로 구독을 먼저 건다
  net.sub(roomTopic, (m) => room?.receive(m))
  const topic = roomTopic
  room = new Room({ id: me, name: nick(), host, rule, expect, saved, isOnline: () => online, send: (m) => net.pub(topic, m), onChange: onRoom })
  onRoom()
}
function onRoom() {
  if (!room) return
  if (room.full) { quit(); return toast('이미 두 사람이 두고 있는 방이에요') }
  session.set('room', { id: me, code: roomTopic.slice(5), kind: roomKind, state: room.snapshot() })
  if (room.g) render()
  else if (room.gone) { quit(); toast('상대가 나갔어요') }
}
function dropRoom() {
  if (!room) return
  room.leave()
  net.unsub(roomTopic)
  room = null
  session.set('room', null)
}
function quit() {
  lobby.stop(); dropRoom()
  solo = null; drawn = ''; overKey = dismissed = null; matchedAt = 0
  clearTimeout(overT); $('over').hidden = true
  scene.setMarks([]); scene.setGhost(null); $('stage').style.cursor = ''
  demo = []; scene.setMoves([])
  show('home')
}

function seek(rule) {
  waiting('상대를 찾고 있어요', `${RULES[rule].name}로 기다리는 중이에요. 누가 들어오면 바로 시작돼요.`)
  lobby.seek(rule)
}
function waiting(title, text, link) {
  $('waitTitle').textContent = title
  $('waitText').textContent = text
  $('linkBox').hidden = !link
  $('link').value = link ?? ''
  show('wait')
}
const linkFor = (code) => `${location.origin}${location.pathname}?room=${code}`
function hostInvite(code, rule, saved) {
  waiting('친구를 불러오세요', `이 링크를 열면 바로 ${RULES[rule].name}로 시작돼요.`, linkFor(code))
  enter({ code, host: true, rule, kind: 'invite', saved })
}

// ---------- 버튼 ----------
const rule = () => document.querySelector('[name=rule]:checked').value
const nick = () => cleanName($('nick').value)
$('nick').value = local.get('nick') ?? '손님' + (100 + Math.floor(Math.random() * 900))
local.set('nick', $('nick').value)
$('nick').onchange = () => { $('nick').value = nick(); local.set('nick', nick()) }
const savedRule = local.get('rule')
if (Object.hasOwn(RULES, savedRule ?? '')) document.querySelector(`[value=${savedRule}]`).checked = true
document.querySelectorAll('[name=rule]').forEach((r) => { r.onchange = () => local.set('rule', rule()) })

$('quick').onclick = () => seek(rule())
$('invite').onclick = () => hostInvite(rand(8), rule())
$('local').onclick = () => { solo = { rule: rule(), moves: [] }; scene.setMoves([]); render() }
$('cancel').onclick = quit
$('copy').onclick = async () => {
  const url = $('link').value
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { return await navigator.share({ title: '오목 한 판 둘래?', url }) } catch (e) { if (e.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요') } catch { $('link').select(); toast('링크를 길게 눌러 복사해 주세요') }
}
$('view').onclick = () => { scene.setView(!scene.top); $('view').textContent = scene.top ? '비스듬히 보기' : '위에서 보기' }
const soundLabel = () => { $('sound').textContent = sound ? '소리 끄기' : '소리 켜기' }
$('sound').onclick = () => { sound = !sound; local.set('sound', sound); soundLabel() }
soundLabel()
$('undo').onclick = () => { solo.moves = solo.moves.slice(0, -1); render() }

// 기권과 대국 중 나가기는 한 번 더 눌러야 실행
function confirmTwice(btn, label, need, run) {
  let t = 0
  btn.onclick = () => {
    if (!need() || t) { clearTimeout(t); t = 0; btn.textContent = label; return run() }
    btn.textContent = '정말요?'
    t = setTimeout(() => { t = 0; btn.textContent = label }, 2500)
  }
}
confirmTwice($('resign'), '기권', () => true, () => room?.resign())
confirmTwice($('leave'), '나가기', () => room?.playing, quit)
$('again').onclick = () => {
  if (solo) { solo.moves = []; return render() }
  if (room.gone) { const r = room.rule; quit(); return seek(r) }
  room.rematch()
}
$('look').onclick = () => { dismissed = overKey; $('over').hidden = true }
$('home2').onclick = quit

// ---------- 시간 ----------
ticker(() => {
  lobby.tick()
  room?.tick()
  if (room?.g) { plates(game()); over(game()) }
  // 짝은 지어졌는데 상대가 사라졌으면 다시 찾는다
  if (room && !room.g && roomKind === 'quick' && Date.now() - matchedAt > 12000) { const r = room.rule; dropRoom(); seek(r) }
  if (document.body.dataset.screen === 'wait' && !online && performance.now() > 12000) $('waitText').textContent = '서버에 연결하는 중이에요. 인터넷 연결을 확인해 주세요.'
})
let rest = 0
setInterval(() => {
  if (document.body.dataset.screen === 'game' || document.hidden) return
  const r = replay(demo, 'renju')
  if (r.winner || r.draw || demo.length > 60) { if (++rest > 5) { rest = 0; demo = []; scene.setMoves([]) } return }
  const p = demoMove(demo)
  if (p == null) { demo = []; return }
  demo = [...demo, p]
  scene.setMoves(demo, { line: replay(demo, 'renju').line })
}, 1100)

// ---------- 시작 ----------
const code = new URLSearchParams(location.search).get('room')
const saved = session.get('room')
if (code) history.replaceState(null, '', location.pathname)
if (code && /^[a-z0-9]{4,20}$/.test(code) && saved?.code !== code) {
  waiting('친구 방에 들어가는 중', '방을 만든 친구가 접속해 있으면 바로 시작돼요.')
  enter({ code, host: false, rule: 'renju', kind: 'invite' })
} else if (saved?.state) {
  me = lobby.id = saved.id
  matchedAt = Date.now()
  const { host, rule: r, expect } = saved.state
  if (host && saved.kind === 'invite' && !saved.state.g) hostInvite(saved.code, r, saved.state)
  else {
    if (!saved.state.g) waiting('상대와 연결하는 중', '잠시만 기다려 주세요.')
    enter({ code: saved.code, host, rule: r, expect, kind: saved.kind, saved: saved.state })
  }
} else show('home')
