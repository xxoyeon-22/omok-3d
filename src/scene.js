import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { N, colorAt } from './rules.js'

const BG = 0x14231f
const HALF = 7.95 // 판 절반 너비(칸 단위)
const THICK = 2.1
const STONE_Y = 0.19
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const pos = (p) => [(p % N) - 7, ((p / N) | 0) - 7]

function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// 비자나무 느낌의 곧은결
function wood(g, w, h, seed = 1) {
  let s = seed
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  g.fillStyle = '#d9a659'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 26; i++) {
    const x = r() * w, bw = w * (0.03 + r() * 0.1)
    const gr = g.createLinearGradient(x - bw, 0, x + bw, 0)
    const tone = r() < 0.5 ? '176,112,45' : '240,200,130'
    gr.addColorStop(0, `rgba(${tone},0)`); gr.addColorStop(0.5, `rgba(${tone},.22)`); gr.addColorStop(1, `rgba(${tone},0)`)
    g.fillStyle = gr; g.fillRect(x - bw, 0, bw * 2, h)
  }
  let x = 0
  while (x < w) {
    x += w * (0.002 + r() * 0.011)
    const a = r() * 6.28, amp = w * 0.003 * (0.4 + r())
    g.strokeStyle = `rgba(122,68,22,${0.08 + r() * 0.24})`
    g.lineWidth = w * (0.0004 + r() * 0.0013)
    g.beginPath()
    for (let y = 0; y <= h; y += h / 24) g.lineTo(x + Math.sin(y / h * 3.5 + a) * amp, y)
    g.stroke()
  }
  for (let i = 0; i < w * 1.6; i++) {
    g.fillStyle = `rgba(95,50,14,${r() * 0.2})`
    g.fillRect(r() * w, r() * h, Math.max(1, w * 0.0006), h * (0.004 + r() * 0.012))
  }
}

export class Scene {
  constructor(el, { onPick, onHover, onLand }) {
    Object.assign(this, { el, onPick, onHover, onLand })
    this.stones = []
    this.anims = []
    this.wins = []
    this.marks = []
    this.inset = { left: 0, right: 0, top: 0, bottom: 0 }
    this.idle = true
    this.t = 0; this.prev = performance.now()

    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    r.setPixelRatio(Math.min(devicePixelRatio, 2))
    r.toneMapping = THREE.ACESFilmicToneMapping
    r.toneMappingExposure = 1.08
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    el.append(r.domElement)

    const s = this.scene = new THREE.Scene()
    s.background = new THREE.Color(BG)
    const pm = new THREE.PMREMGenerator(r)
    s.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture
    s.environmentIntensity = 0.38

    this.camera = new THREE.PerspectiveCamera(30, 1, 1, 200)
    this.controls = new OrbitControls(this.camera, r.domElement)
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minPolarAngle: 0.001, maxPolarAngle: 1.25, rotateSpeed: 0.6 })
    this.camera.position.set(0, 30, 24)

    this.lights(); this.table(); this.board(); this.bowls(); this.dust(); this.helpers()
    this.input()
    new ResizeObserver(() => this.resize()).observe(el)
    this.resize()
    this.setView(false, true)
    r.setAnimationLoop(() => this.frame())
  }

  lights() {
    const key = new THREE.DirectionalLight(0xffe2b8, 3.1)
    key.position.set(-11, 19, -9)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 4, far: 55 })
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 4
    const rim = new THREE.DirectionalLight(0x8fd0bd, 0.8)
    rim.position.set(14, 8, 10)
    this.scene.add(key, rim)
  }

  table() {
    const tex = canvas(1024, 1024, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.32, '#bbb'); gr.addColorStop(1, '#000')
      g.fillStyle = gr; g.fillRect(0, 0, w, w)
    })
    tex.colorSpace = THREE.NoColorSpace
    const m = new THREE.Mesh(new THREE.CircleGeometry(48, 64),
      new THREE.MeshStandardMaterial({ color: 0x223a33, roughness: 0.7, transparent: true, alphaMap: tex }))
    m.rotation.x = -Math.PI / 2
    m.position.y = -THICK - 1.15
    m.receiveShadow = true
    this.scene.add(m)
  }

  board() {
    const side = canvas(1024, 256, (g, w, h) => wood(g, h * 4, w, 77))
    const body = new THREE.Mesh(new RoundedBoxGeometry(HALF * 2, THICK, HALF * 2, 5, 0.16),
      new THREE.MeshPhysicalMaterial({ map: side, color: 0xe8c08a, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5 }))
    body.position.y = -THICK / 2 - 0.005
    const size = HALF * 2 - 0.3
    const top = canvas(2048, 2048, (g, w) => {
      wood(g, w, w, 4242)
      const u = w / size, at = (v) => w / 2 + v * u
      g.strokeStyle = 'rgba(38,20,8,.88)'
      for (let i = -7; i <= 7; i++) {
        g.lineWidth = Math.abs(i) === 7 ? 7 : 4.2
        g.beginPath(); g.moveTo(at(i), at(-7)); g.lineTo(at(i), at(7)); g.moveTo(at(-7), at(i)); g.lineTo(at(7), at(i)); g.stroke()
      }
      g.fillStyle = 'rgba(38,20,8,.95)'
      for (const [x, y] of [[0, 0], [-4, -4], [4, -4], [-4, 4], [4, 4]]) { g.beginPath(); g.arc(at(x), at(y), 11, 0, 7); g.fill() }
    })
    const face = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
      new THREE.MeshPhysicalMaterial({ map: top, roughness: 0.46, clearcoat: 0.3, clearcoatRoughness: 0.45 }))
    face.rotation.x = -Math.PI / 2
    face.position.y = 0.002
    this.scene.add(body, face)
    body.castShadow = body.receiveShadow = face.receiveShadow = true

    const leg = new THREE.LatheGeometry([[0, 0], [0.55, 0], [0.75, 0.15], [1.05, 0.62], [1.0, 1.0], [0.8, 1.25], [0, 1.25]].map(([x, y]) => new THREE.Vector2(x, y)), 32)
    const lm = new THREE.MeshStandardMaterial({ color: 0x9c6531, roughness: 0.5 })
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const m = new THREE.Mesh(leg, lm)
      m.position.set(x * 6.3, -THICK - 1.15, z * 6.3); m.castShadow = true
      this.scene.add(m)
    }
  }

  stoneMesh(c) {
    if (!this.geo) {
      this.geo = new THREE.SphereGeometry(0.465, 40, 24).scale(1, 0.41, 1)
      this.mats = {
        1: new THREE.MeshPhysicalMaterial({ color: 0x0c0e10, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.28 }),
        2: new THREE.MeshPhysicalMaterial({ color: 0xf3eee2, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.14 }),
      }
    }
    const m = new THREE.Mesh(this.geo, this.mats[c])
    m.castShadow = m.receiveShadow = true
    return m
  }

  bowls() {
    const pts = [[0, 0], [1.3, 0], [1.75, 0.25], [2.2, 1.0], [2.15, 1.7], [1.85, 2.05], [1.7, 2.0], [1.95, 1.6], [1.95, 1.0], [1.5, 0.45], [0, 0.35]]
    const geo = new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(48), 56)
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x5e2c17, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide })
    for (const c of [1, 2]) {
      const g = new THREE.Group(), sx = c === 1 ? 1 : -1
      const bowl = new THREE.Mesh(geo, mat)
      bowl.castShadow = bowl.receiveShadow = true
      g.add(bowl)
      for (let i = 0; i < 34; i++) {
        const a = i * 2.4, rr = Math.sqrt(i / 34) * 1.45, st = this.stoneMesh(c)
        st.position.set(Math.cos(a) * rr, 1.62 - rr * 0.22 + (i % 3) * 0.07, Math.sin(a) * rr)
        st.rotation.set(Math.sin(i * 7) * 0.4, 0, Math.cos(i * 5) * 0.4)
        g.add(st)
      }
      g.position.set(sx * 11.2, -THICK - 1.15, c === 1 ? 3.6 : 7.2)
      this.scene.add(g)
      if (c === 2) this.leftBowl = g
    }
  }

  dust() {
    const n = 70, a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) a.set([(Math.random() - 0.5) * 34, Math.random() * 13 - 2, (Math.random() - 0.5) * 30], i * 3)
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3))
    const dot = canvas(64, 64, (c) => {
      const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      gr.addColorStop(0, 'rgba(255,226,175,1)'); gr.addColorStop(1, 'rgba(255,226,175,0)')
      c.fillStyle = gr; c.fillRect(0, 0, 64, 64)
    })
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size: 0.16, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }))
    this.scene.add(this.motes)
  }

  helpers() {
    const flat = (geo, color, opacity = 1) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }))
      m.rotation.x = -Math.PI / 2; m.visible = false
      this.scene.add(m)
      return m
    }
    this.last = flat(new THREE.RingGeometry(0.13, 0.2, 40), 0xe2553a)
    this.ripple = flat(new THREE.RingGeometry(0.47, 0.53, 56), 0xffe0ad)
    this.aim = flat(new THREE.RingGeometry(0.49, 0.55, 48), 0xe2553a)
    this.ghosts = {}
    for (const c of [1, 2]) {
      const g = this.stoneMesh(c)
      g.material = g.material.clone(); g.material.transparent = true; g.material.opacity = 0.55
      g.castShadow = false; g.visible = false; g.position.y = STONE_Y
      this.ghosts[c] = g; this.scene.add(g)
    }
    const bar = new THREE.PlaneGeometry(0.46, 0.085)
    const b2 = bar.clone().rotateZ(-Math.PI / 4); bar.rotateZ(Math.PI / 4)
    this.xGeo = [bar, b2]
    this.xMat = new THREE.MeshBasicMaterial({ color: 0xb3261a, toneMapped: false })
  }

  // ---------- 상태 반영 ----------
  setMoves(moves, { line = null, animate = true } = {}) {
    let same = 0
    while (same < this.stones.length && this.stones[same].userData.p === moves[same]) same++
    while (this.stones.length > same) {
      const m = this.stones.pop()
      this.anims = this.anims.filter((a) => a.m !== m)
      this.scene.remove(m)
    }
    // 탭이 가려져 있던 사이 밀린 낙하는 바로 끝낸다
    if (same < moves.length) {
      for (const { m } of this.anims) { m.position.y = STONE_Y; m.rotation.z = 0 }
      this.anims = []
    }
    for (let i = same; i < moves.length; i++) {
      const m = this.stoneMesh(colorAt(i)), [x, z] = pos(moves[i])
      m.userData.p = moves[i]
      m.position.set(x, STONE_Y, z)
      m.rotation.y = i * 1.7
      this.scene.add(m); this.stones.push(m)
      if (animate && i === moves.length - 1 && !calm) { m.position.y = 4; this.anims.push({ m, t: 0 }) }
      else if (animate && i === moves.length - 1) this.onLand?.()
    }
    const lm = this.stones.at(-1)
    this.showLast = !!lm && !line
    if (lm) this.last.position.set(lm.position.x, STONE_Y * 2 + 0.012, lm.position.z)
    this.wins = line ? line.map((p) => this.stones.find((s) => s.userData.p === p)).filter(Boolean) : []
    this.winT = 0
    if (!line && this.halos) { this.halos.forEach((h) => this.scene.remove(h)); this.halos = null }
    if (line && !this.halos) this.halos = this.wins.map((s) => {
      const h = this.aim.clone(); h.material = this.ripple.material.clone(); h.material.color.set(0xffb547); h.material.opacity = 0
      h.position.set(s.position.x, 0.02, s.position.z); h.scale.setScalar(1.05); h.visible = true
      this.scene.add(h)
      return h
    })
  }

  setMarks(points) {
    this.marks.forEach((m) => this.scene.remove(m))
    this.marks = points.map((p) => {
      const g = new THREE.Group(), [x, z] = pos(p)
      for (const geo of this.xGeo) { const m = new THREE.Mesh(geo, this.xMat); m.rotation.x = -Math.PI / 2; g.add(m) }
      g.position.set(x, 0.014, z)
      this.scene.add(g)
      return g
    })
  }

  /** 놓을 자리 미리보기. p=null이면 숨김 */
  setGhost(p, c, aim = false) {
    for (const k of [1, 2]) this.ghosts[k].visible = p != null && k === c
    this.aim.visible = p != null && aim
    if (p == null) return
    const [x, z] = pos(p)
    this.ghosts[c].position.set(x, STONE_Y, z)
    this.aim.position.set(x, 0.02, z)
  }

  // ---------- 카메라 ----------
  setIdle(v) { this.idle = v; this.controls.enabled = !v }
  setInset(i) { this.inset = { ...this.inset, ...i }; this.resize() }
  setView(top, now = false) {
    this.top = top
    const narrow = this.w < 760
    this.goal = { polar: top ? 0.001 : narrow ? 0.5 : 0.72, azim: 0, dist: this.fit(top) }
    if (now || calm) { this.place(this.goal); this.goal = null }
  }
  fit(top) {
    const { left, right, top: t, bottom } = this.inset
    const vw = Math.max(200, this.w - left - right), vh = Math.max(200, this.h - t - bottom)
    const tan = Math.tan((this.camera.fov * Math.PI) / 360)
    const narrow = this.w < 760
    const needW = narrow ? HALF + (top ? 0.35 : 1.4) : HALF + (top ? 1 : 3.6)
    const needH = top ? HALF + 0.8 : HALF + 0.4
    return Math.max((needW / tan) * (this.h / vw), (needH / tan) * (this.h / vh))
  }
  place({ polar, azim, dist }) {
    this.camera.position.setFromSphericalCoords(dist, polar, azim)
    this.camera.lookAt(0, 0, 0)
  }
  resize() {
    const w = this.w = this.el.clientWidth || 1, h = this.h = this.el.clientHeight || 1
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    const { left, right, top, bottom } = this.inset
    this.camera.setViewOffset(w, h, -(left - right) / 2, -(top - bottom) / 2, w, h)
    const d = this.fit(this.top)
    this.controls.minDistance = d * 0.45; this.controls.maxDistance = d * 1.35
    if (this.ready) this.setView(this.top)
    this.ready = true
  }

  // ---------- 입력 ----------
  input() {
    const el = this.renderer.domElement, ray = new THREE.Raycaster(), v = new THREE.Vector2(), hit = new THREE.Vector3()
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const at = (e) => {
      const r = el.getBoundingClientRect()
      v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(v, this.camera)
      if (!ray.ray.intersectPlane(plane, hit)) return null
      const x = Math.round(hit.x) + 7, y = Math.round(hit.z) + 7
      return x < 0 || y < 0 || x >= N || y >= N ? null : y * N + x
    }
    let down = null, touches = 0
    el.addEventListener('pointerdown', (e) => { touches++; down = touches === 1 && e.button === 0 ? [e.clientX, e.clientY] : null })
    addEventListener('pointerup', (e) => {
      touches = Math.max(0, touches - 1)
      if (!down || e.target !== el) return
      const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1])
      down = null
      if (moved < 7) { const p = at(e); if (p != null) this.onPick(p, e.pointerType !== 'mouse') }
    })
    addEventListener('pointercancel', () => { touches = 0; down = null })
    el.addEventListener('pointermove', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) >= 7) this.goal = null // 판을 돌리기 시작하면 카메라 이동을 멈춘다
       if (e.pointerType === 'mouse') this.onHover(e.buttons ? null : at(e)) })
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.onHover(null) })
  }

  frame() {
    const now = performance.now(), dt = Math.min((now - this.prev) / 1000, 0.05), t = (this.t += dt)
    this.prev = now
    this.leftBowl.visible = !this.idle
    for (const a of this.anims) {
      a.t += dt / 0.24
      if (a.t < 1) a.m.position.y = STONE_Y + 3.8 * (1 - a.t * a.t)
      else {
        if (!a.hit) {
          a.hit = true; this.onLand?.()
          this.ripple.position.set(a.m.position.x, 0.016, a.m.position.z); this.rt = 0
        }
        const k = a.t - 1
        a.m.position.y = STONE_Y + Math.abs(Math.sin(k * 5)) * 0.16 * Math.exp(-k * 3.6)
        a.m.rotation.z = Math.sin(k * 14) * 0.07 * Math.exp(-k * 3)
        if (k > 1.6) { a.m.position.y = STONE_Y; a.m.rotation.z = 0; a.done = true }
      }
    }
    this.anims = this.anims.filter((a) => !a.done)
    this.last.visible = this.showLast && !this.anims.some((a) => !a.hit)
    if (this.rt != null && (this.rt += dt * 2.2) < 1) {
      this.ripple.visible = true
      this.ripple.scale.setScalar(1 + this.rt * 1.1); this.ripple.material.opacity = 0.7 * (1 - this.rt)
    } else this.ripple.visible = false
    if (this.wins.length) {
      this.winT += dt
      this.wins.forEach((s, i) => {
        const k = this.winT - 0.55 - i * 0.12
        if (k <= 0) return
        const c = k % 2.6
        if (!calm) s.position.y = STONE_Y + (c < 0.5 ? Math.sin((c / 0.5) * Math.PI) * 0.75 : 0)
        if (this.halos?.[i]) this.halos[i].material.opacity = Math.min(1, k * 3)
      })
    }
    if (!calm) {
      this.motes.position.y = Math.sin(t * 0.13) * 0.8
      this.motes.rotation.y = t * 0.012
    }
    if (this.goal) {
      const sp = new THREE.Spherical().setFromVector3(this.camera.position), k = 1 - Math.exp(-dt * 5)
      const d = { polar: this.goal.polar - sp.phi, azim: this.goal.azim - sp.theta, dist: this.goal.dist - sp.radius }
      this.place({ polar: sp.phi + d.polar * k, azim: sp.theta + d.azim * k, dist: sp.radius + d.dist * k })
      if (Math.abs(d.polar) + Math.abs(d.azim) + Math.abs(d.dist) * 0.05 < 0.004) this.goal = null
    } else {
      // 첫 화면에서는 판이 글자를 덮지 않을 만큼만 천천히 흔들린다
      if (this.idle && !calm) {
        const sp = new THREE.Spherical().setFromVector3(this.camera.position)
        this.place({ polar: sp.phi, azim: sp.theta + (Math.sin(t * 0.22) * 0.3 - sp.theta) * Math.min(1, dt * 0.8), dist: sp.radius })
      } else this.controls.update()
    }
    this.renderer.render(this.scene, this.camera)
  }
}
