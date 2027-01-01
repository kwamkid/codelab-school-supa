// components/vex/builder/bend-joint.ts — the joint shown where a part is folded: pull the free end up or down.
// A ball on the fold (slides along the part), a handle on the end that moves, the angle written beside it. No React.

import * as T from 'three'

/** What the bench knows about the fold. */
export interface Fold {
  /** the fold line, on the half that stays still */
  at: T.Vector3
  /** way the free end runs when it is flat, and the axis it turns about (both world, length 1) */
  flat: T.Vector3
  turn: T.Vector3
  /** +1: the free end turns by +deg about `turn`, −1: by −deg */
  side: 1 | -1
  /** length of the free end and of the fold line, mm */
  reach: number
  wide: number
  deg: number
  max: number
}
const rad = (deg: number) => (deg * Math.PI) / 180
/** degrees per step while pulling; the number field takes any */
const STEP = 5

/** New points: a geometry does not grow by itself. */
function redraw(o: T.Mesh | T.Line, points: T.Vector3[]) {
  o.geometry.dispose()
  o.geometry = new T.BufferGeometry().setFromPoints(points)
}

/** Round button with an arrow up and one down. */
function knob(colour: T.Color) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  const disc = (r: number, fill: string) => {
    x.fillStyle = fill
    x.beginPath()
    x.arc(64, 64, r, 0, Math.PI * 2)
    x.fill()
  }
  disc(62, '#ffffff')
  disc(54, `#${colour.getHexString()}`)
  x.strokeStyle = '#ffffff'
  x.lineWidth = 9
  x.lineCap = x.lineJoin = 'round'
  x.stroke(new Path2D('M64 30 V98 M46 47 L64 29 L82 47 M46 81 L64 99 L82 81'))
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  const s = new T.Sprite(new T.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }))
  s.renderOrder = 15
  return s
}

export class BendJoint {
  readonly group = new T.Group()
  private ball: T.Mesh
  private pin: T.Mesh
  private handle: T.Sprite
  private arm = new T.Line(new T.BufferGeometry())
  private range = new T.LineSegments(new T.BufferGeometry())
  private fan = new T.Mesh(new T.BufferGeometry())
  private sign: T.Sprite
  private paper = document.createElement('canvas')
  private written = ''
  private fold: Fold | null = null
  /** pulled: where the free end was taken hold of, from the fold */
  private held: { from: T.Vector3; deg: number; off: T.Vector2 } | null = null

  constructor(private colour: T.Color, private font: string) {
    const flat = (opacity = 1, color: T.ColorRepresentation = colour) => ({ color, opacity, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
    const mesh = (g: T.BufferGeometry, order: number, color?: T.ColorRepresentation) => {
      const m = new T.Mesh(g, new T.MeshBasicMaterial(flat(1, color)))
      m.renderOrder = order
      return m
    }
    this.pin = mesh(new T.CylinderGeometry(1, 1, 1, 16), 10)
    this.ball = mesh(new T.SphereGeometry(1, 24, 16), 12)
    const ring = mesh(new T.SphereGeometry(1.35, 24, 16), 11, '#ffffff')
    this.ball.add(ring)
    this.handle = knob(colour)
    this.arm.material = new T.LineBasicMaterial(flat())
    this.range.material = new T.LineBasicMaterial(flat(0.45))
    this.fan.material = new T.MeshBasicMaterial({ ...flat(0.28), side: T.DoubleSide })
    this.arm.renderOrder = this.range.renderOrder = this.fan.renderOrder = 9
    const ink = new T.CanvasTexture(this.paper)
    ink.colorSpace = T.SRGBColorSpace
    this.sign = new T.Sprite(new T.SpriteMaterial({ map: ink, depthTest: false, transparent: true, toneMapped: false }))
    this.sign.renderOrder = 14
    for (const o of [this.arm, this.range, this.fan]) o.frustumCulled = false
    this.group.add(this.pin, this.ball, this.handle, this.arm, this.range, this.fan, this.sign)
  }

  /** A way from the fold, turned as far as `deg` folds it. */
  private turned = (v: T.Vector3, deg: number, f = this.fold!) => v.clone().applyAxisAngle(f.turn, rad(deg) * f.side)
  private get far() {
    return T.MathUtils.clamp(this.fold!.reach, 28, 90)
  }

  show(fold: Fold | null) {
    this.fold = fold
    this.group.visible = !!fold
    if (!fold) return
    const { at, flat, turn, deg, max, wide } = fold
    const far = this.far
    const point = (d: number, r: number) => at.clone().addScaledVector(this.turned(flat, d), r)
    this.ball.position.copy(at)
    this.pin.position.copy(at)
    this.pin.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), turn)
    this.pin.scale.y = wide
    this.handle.position.copy(point(deg, far))
    redraw(this.arm, [at, this.handle.position])
    // the whole swing with a mark every 15°, and what is folded so far filled in
    const swing: T.Vector3[] = []
    for (let d = -max; d < max; d += 5) swing.push(point(d, far), point(d + 5, far))
    for (let d = -max; d <= max; d += 15) swing.push(point(d, far * (d % 45 ? 0.94 : 0.86)), point(d, far))
    redraw(this.range, swing)
    const n = Math.max(1, Math.ceil(Math.abs(deg) / 5))
    const fan: T.Vector3[] = []
    for (let i = 0; i < n; i++) fan.push(at, point((deg * i) / n, far * 0.8), point((deg * (i + 1)) / n, far * 0.8))
    redraw(this.fan, fan)
    this.sign.position.copy(point(deg / 2, far * (deg ? 0.55 : 0.5)))
    this.write(`${Math.abs(deg)}°`)
  }

  private write(text: string) {
    if (text === this.written) return
    this.written = text
    const c = this.paper, x = c.getContext('2d')!
    c.width = 192
    c.height = 96
    x.fillStyle = `#${this.colour.getHexString()}`
    x.beginPath()
    x.roundRect(4, 4, 184, 88, 44)
    x.fill()
    x.fillStyle = '#ffffff'
    x.font = `700 60px ${this.font}`
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillText(text, 100, 51)
    ;(this.sign.material.map as T.Texture).needsUpdate = true
  }

  /** Before every drawing: handles keep their size on the screen. */
  fit(camera: T.PerspectiveCamera, high: number) {
    if (!this.fold) return
    const px = (this.fold.at.distanceTo(camera.position) * 2 * Math.tan(rad(camera.fov / 2))) / high
    this.ball.scale.setScalar(px * 7)
    this.pin.scale.x = this.pin.scale.z = px * 2.5
    this.handle.scale.setScalar(px * 46)
    // the two arrows point the way it can be pulled, as seen from here
    const { position } = this.handle
    const way = this.fold.turn.clone().cross(this.turned(this.fold.flat, this.fold.deg))
    const [a, b] = [position.clone(), position.clone().addScaledVector(way, px * 10)].map((p) => p.project(camera))
    const [dx, dy] = [(b.x - a.x) * camera.aspect, b.y - a.y]
    if (Math.hypot(dx, dy) > 1e-4) (this.handle.material as T.SpriteMaterial).rotation = Math.atan2(dy, dx) - Math.PI / 2
    this.sign.scale.set(px * 60, px * 30, 1)
  }

  /** What is under the pointer: the handle, the ball, or neither. `mouse` in −1…1. */
  under(mouse: T.Vector2, camera: T.PerspectiveCamera, box: { w: number; h: number }): 'pull' | 'slide' | null {
    if (!this.fold) return null
    const away = (o: T.Object3D) => {
      const p = o.position.clone().project(camera)
      return Math.hypot(((p.x - mouse.x) * box.w) / 2, ((p.y - mouse.y) * box.h) / 2)
    }
    const [pull, slide] = [away(this.handle), away(this.ball)]
    return pull < 34 && pull <= slide ? 'pull' : slide < 20 ? 'slide' : null
  }

  /** Take hold of the free end, by the handle or at `hit`. */
  hold(mouse: T.Vector2, camera: T.PerspectiveCamera, hit?: T.Vector3) {
    const p = hit ?? this.handle.position
    const seen = p.clone().project(camera)
    this.held = { from: p.clone().sub(this.fold!.at), deg: this.fold!.deg, off: new T.Vector2(seen.x - mouse.x, seen.y - mouse.y) }
  }
  /** The angle that brings the held spot closest to the pointer on the screen; works from every side. */
  pull(mouse: T.Vector2, camera: T.PerspectiveCamera): number {
    const { held, fold } = this
    if (!held || !fold) return 0
    let best = { deg: fold.deg, d: Infinity }
    for (let d = -fold.max; d <= fold.max; d++) {
      const p = fold.at.clone().add(this.turned(held.from, d - held.deg)).project(camera)
      // seen edge-on two angles look alike: stay with the one nearby
      const away = Math.hypot((p.x - mouse.x - held.off.x) * camera.aspect, p.y - mouse.y - held.off.y) + Math.abs(d - fold.deg) * 0.0006
      if (away < best.d) best = { deg: d, d: away }
    }
    return T.MathUtils.clamp(Math.round(best.deg / STEP) * STEP, -fold.max, fold.max)
  }

  dispose() {
    this.group.removeFromParent()
    this.group.traverse((o) => {
      const m = o as T.Mesh
      m.geometry?.dispose()
      ;(m.material as T.Material | undefined)?.dispose()
    })
    this.sign.material.map?.dispose()
    this.handle.material.map?.dispose()
  }
}
