// lib/vex/demo-stage.ts — tiny 3D stage of the demo robot: turn it with a finger, put it together in steps.
// Not the builder's engine (that one edits models). Pulls in three.js: import it lazily.

import { DirectionalLight, Group, HemisphereLight, MathUtils, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three'
import { DEMO_PARTS, DEMO_PIECES, DEMO_STEPS } from './demo-robot'
import { loadPartModel } from './part-model'

const IDLE_RAD_S = 0.35
const WHEEL_RAD_S = 4
const IDLE_AFTER_MS = 1500
const MOVE_MS = 750
const TILT = 0.42
const MARGIN = 1.03
/** What must stay in view however it is turned: circles round the middle, [radius, height] in mm */
type Rims = [number, number][]
const WHOLE: Rims = [[124, 0], [124, 64], [88, 108]]
const APART: Rims = [[246, 18], [246, 46], [206, 0], [206, 64], [88, 238]]
const X = new Vector3(1, 0, 0)

interface Piece {
  obj: Group
  at: Vector3
  turn: Quaternion
  out: Vector3
  step: number
  spin: boolean
  /** 1 = waiting outside, 0 = in place */
  away: number
}

export class DemoStage {
  private renderer = new WebGLRenderer({ antialias: true, alpha: true })
  private scene = new Scene()
  private camera = new PerspectiveCamera(28, 1, 10, 6000)
  private robot = new Group()
  private pieces: Piece[] = []
  private done = DEMO_STEPS.length
  private played = false
  private yaw = 0.7
  private wide = 0
  /** camera for the whole robot / the pieces apart: [distance, height it looks at] */
  private near: [number, number] = [1, 0]
  private far: [number, number] = [1, 0]
  private wheel = 0
  private touched = -Infinity
  private grab: number | null = null
  private frame = 0
  private last = 0
  private seen = true
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  private size: ResizeObserver
  private view: IntersectionObserver

  constructor(private box: HTMLElement) {
    const el = this.renderer.domElement
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    box.append(el)
    this.scene.add(new HemisphereLight('#ffffff', '#9aa3b5', 2.1), this.robot, this.camera)
    const key = new DirectionalLight('#ffffff', 2.4)
    key.position.set(1, 2, 1.5)
    this.camera.add(key)
    el.addEventListener('pointerdown', this.onDown)
    el.addEventListener('pointermove', this.onMove)
    el.addEventListener('pointerup', this.onUp)
    el.addEventListener('pointercancel', this.onUp)
    this.size = new ResizeObserver(this.resize)
    this.size.observe(box)
    this.view = new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake() })
    this.view.observe(box)
    this.resize()
  }

  async load() {
    const models = new Map(await Promise.all(DEMO_PARTS.map(async (p) => [p.id, (await loadPartModel(p)).scene] as const)))
    this.pieces = DEMO_PIECES.map(([id, p, q, step, out, spin]) => {
      const obj = models.get(id)!.clone()
      this.robot.add(obj)
      return { obj, at: new Vector3(...p), turn: new Quaternion(...q), out: new Vector3(...out), step, spin: !!spin, away: 0 }
    })
    this.wake()
  }

  /** `steps` in place, the rest waiting outside. */
  show(steps: number) {
    this.done = steps
    this.played = true
    this.wake()
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.size.disconnect()
    this.view.disconnect()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private wake() {
    if (this.frame || !this.seen) return
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  private tick = (now: number) => {
    this.frame = 0
    const dt = Math.min(0.1, Math.max(0, now - this.last) / 1000)
    this.last = now
    const whole = this.done === DEMO_STEPS.length
    const step = this.still ? 1 : (dt * 1000) / MOVE_MS
    const go = (from: number, to: number) => (from < to ? Math.min(to, from + step) : Math.max(to, from - step))
    if (!this.still && this.grab === null && now - this.touched > IDLE_AFTER_MS) this.yaw += IDLE_RAD_S * dt
    this.wide = go(this.wide, whole ? 0 : 1)
    for (const p of this.pieces) p.away = go(p.away, p.step < this.done ? 0 : 1)
    if (whole && this.played && !this.still && this.pieces.every((p) => !p.away)) this.wheel += WHEEL_RAD_S * dt
    this.draw()
    // standing still for good only when motion is unwanted; else it keeps turning while on screen
    if (!this.still) this.wake()
  }

  private draw() {
    const roll = new Quaternion().setFromAxisAngle(X, this.wheel)
    for (const p of this.pieces) {
      p.obj.position.copy(p.at).addScaledVector(p.out, MathUtils.smoothstep(p.away, 0, 1))
      p.obj.quaternion.copy(p.turn)
      if (p.spin) p.obj.quaternion.premultiply(roll)
    }
    this.robot.rotation.y = this.yaw
    const k = MathUtils.smoothstep(this.wide, 0, 1)
    const dist = MathUtils.lerp(this.near[0], this.far[0], k)
    const middle = new Vector3(0, MathUtils.lerp(this.near[1], this.far[1], k), 0)
    this.camera.position.set(0, Math.sin(TILT), Math.cos(TILT)).multiplyScalar(dist).add(middle)
    this.camera.lookAt(middle)
    this.renderer.render(this.scene, this.camera)
  }

  /** Closest camera that shows all of it, and the height to look at that allows it. */
  private fit(rims: Rims): [number, number] {
    const up = Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)]
    let best: [number, number] = [Infinity, 0]
    for (let look = 0; look <= 160; look += 2) {
      let dist = 0
      for (const [r, y] of rims) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
          const [x, z, h] = [r * Math.cos(a), r * Math.sin(a), y - look]
          const toward = h * sin + z * cos
          dist = Math.max(dist, toward + Math.abs(x) / (up * this.camera.aspect), toward + Math.abs(h * cos - z * sin) / up)
        }
      }
      if (dist < best[0]) best = [dist, look]
    }
    return [best[0] * MARGIN, best[1]]
  }

  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.box
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.near = this.fit(WHOLE)
    this.far = this.fit(APART)
    this.draw()
    this.wake()
  }

  private onDown = (e: PointerEvent) => {
    this.grab = e.clientX
    this.renderer.domElement.setPointerCapture(e.pointerId)
  }
  private onMove = (e: PointerEvent) => {
    if (this.grab === null) return
    this.yaw += (e.clientX - this.grab) * 0.01
    this.grab = e.clientX
    this.wake()
  }
  private onUp = () => {
    this.grab = null
    this.touched = performance.now()
  }
}
