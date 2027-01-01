// components/vex/builder/workshop.ts — the bench of the 3D builder: one part cut, bent or resized. No React.
// Shows the cut line and a live preview on the part itself; the engine only gets the finished pieces back.
// What may be done to a part and the geometry: lib/vex/shape-mods.ts. The saw: saw.ts.

import * as T from 'three'
import { changeModel, type PartModel } from '@/lib/vex/part-model'
import type { VexPart } from '@/lib/vex/parts'
import { allowedFor, keepPlace, MAX_BENDS, MIN_PIECE, modsId, NOTCH_FROM, parseMods, type Allowed, type Mods } from '@/lib/vex/shape-mods'
import { tr } from '@/lib/i18n'
import { BendJoint, type Fold } from './bend-joint'
import { shout, sawThrough } from './saw'

type Axis = 0 | 1 | 2
export type ShopTool = 'cut' | 'bend' | 'size'
export interface ShopState {
  id: string
  tools: ShopTool[]
  tool: ShopTool
  /** place of the cut or bend, and how long the part is there, mm */
  at: number
  length: number
  /** it can also be cut the other way / folded about another side */
  ways: number
  deg: number
  maxDeg: number
  /** the sides of a profile are cut open to let it fold this far */
  notched: boolean
  /** own part: x y z · shaft: only its length */
  size: number[]
  /** longest a shaft is sold */
  max: number | null
  changed: boolean
  busy: boolean
}
export interface Piece {
  id: string
  p: T.Vector3
  q: T.Quaternion
}
export interface ShopHost {
  scene: T.Scene
  camera: T.PerspectiveCamera
  box: HTMLElement
  draw: () => void
  changed: () => void
  tell: (message: string) => void
  /** the whole part, uncut */
  base: PartModel
  now: PartModel
  item: { id: string; p: T.Vector3; q: T.Quaternion }
  obj: T.Group
  tint: (obj: T.Object3D, look: 'selected' | null) => void
  /** replaces the part by these pieces; their drawn copies come back */
  /** camera on this object when it does not fit the view any more */
  look: (obj: T.Object3D) => void
  /** the same, seen from that side */
  lookFrom: (obj: T.Object3D, from: T.Vector3) => void
  finish: (pieces: Piece[]) => Promise<T.Object3D[] | null>
}

/** V5 hole pitch: a cut on it goes between two holes */
const PITCH = 12.7
const unit = (a: number) => new T.Vector3().setComponent(a, 1)
const between = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export class Workshop {
  private part: VexPart
  private can: Allowed
  private tools: ShopTool[]
  private tool: ShopTool
  private mods: Mods
  private long: Axis
  /** picked cut direction / fold side */
  private way = 0
  /** mm from the low end of the uncut part */
  private s: number
  private deg = 0
  private busy = false
  private line = new T.Group()
  private sheet: T.Mesh
  private edge: T.LineSegments
  /** the part as it would be */
  private preview: { model: PartModel; piece: Piece; obj: T.Group } | null = null
  /** what the pointer took hold of */
  private grip: 'slide' | 'pull' | null = null
  /** pressed on the free end of a fold: dragging folds it, a tap puts the joint there */
  private press: { mouse: T.Vector2; s: number; hit: T.Vector3 } | null = null
  private joint: BendJoint
  /** the fold shown was already in the part: leaving it starts a new, flat one */
  private taken = false

  constructor(private h: ShopHost, colour: T.Color, blue: T.Color) {
    this.part = h.base.part
    this.can = allowedFor(this.part, h.base.size)
    this.mods = parseMods(h.item.id)
    this.long = ([0, 1, 2] as Axis[]).reduce((a, b) => (h.base.size[b] > h.base.size[a] + 1e-6 ? b : a), 0 as Axis)
    this.tools = toolsOf(this.can)
    this.tool = this.tools[0]
    this.sheet = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false }))
    this.edge = new T.LineSegments(new T.EdgesGeometry(this.sheet.geometry), new T.LineBasicMaterial({ color: colour, depthTest: false, transparent: true }))
    this.edge.renderOrder = 9
    this.line.add(this.sheet, this.edge)
    this.joint = new BendJoint(blue, getComputedStyle(h.box).fontFamily)
    h.scene.add(this.line, this.joint.group)
    this.s = this.snap(this.middle())
    if (this.tool === 'bend') this.seeFold()
    this.show()
  }

  // ── measures ──
  private get full() {
    return this.h.base.size.map((v, k) => v * this.mods.scale[k])
  }
  /** a fold always goes across the long side */
  private get axis(): Axis {
    return this.tool === 'cut' ? this.can.cut[this.way % this.cutWays()] : this.long
  }
  private cutWays = () => (this.mods.bends.length ? 1 : this.can.cut.length)
  /** sides a fold can turn about: a flat sheet only one, a profile two */
  private foldSides(): Axis[] {
    const order = ([0, 1, 2] as Axis[]).filter((a) => a !== this.long).sort((a, b) => this.full[b] - this.full[a])
    return this.full[order[1]] < 4 ? [order[0]] : order
  }
  private span(axis = this.axis): [number, number] {
    return this.mods.cut[axis] ?? [0, this.full[axis]]
  }
  private wide = (k: number) => {
    const [a, b] = this.span(k as Axis)
    return b - a
  }
  private middle() {
    const [a, b] = this.span()
    return (a + b) / 2
  }
  private get step() {
    return this.part.own ? 1 : this.part.c === 'structure' ? PITCH : 3.175
  }
  private snap(s: number) {
    const [a, b] = this.span()
    const at = this.part.own ? a + Math.round((s - a) / this.step) * this.step : Math.round(s / this.step) * this.step
    return between(at, a + MIN_PIECE, b - MIN_PIECE)
  }

  state(): ShopState {
    const [a, b] = this.span()
    const r = (v: number) => Math.round(v * 10) / 10
    return {
      id: this.h.item.id, tools: this.tools, tool: this.tool, at: r(this.s - a), length: r(b - a),
      ways: this.tool === 'cut' ? this.cutWays() : this.tool === 'bend' ? this.foldSides().length : 1,
      deg: this.deg, maxDeg: this.can.bend, notched: this.tool === 'bend' && Math.abs(this.deg) > NOTCH_FROM && this.foldSides().length > 1,
      size: (this.can.stretch === 'length' ? [this.long] : ([0, 1, 2] as Axis[])).map((k) => r(this.wide(k))),
      max: this.can.max ?? null, changed: !!this.preview && this.preview.piece.id !== this.h.item.id, busy: this.busy,
    }
  }

  // ── what the panel asks for ──
  setTool(tool: ShopTool) {
    if (this.busy || !this.tools.includes(tool)) return
    this.tool = tool
    this.way = 0
    this.deg = 0
    this.taken = false
    this.mods = parseMods(this.h.item.id)
    this.s = this.snap(this.middle())
    this.drop()
    if (tool === 'bend') this.seeFold()
    this.onPlace()
  }
  turnWay() {
    if (this.busy) return
    this.way++
    if (this.tool === 'cut') this.s = this.snap(this.middle())
    else this.seeFold()
    this.onPlace()
  }
  /** A fold is only seen from beside it: the camera goes there, on the side it is already on. */
  private seeFold() {
    const { turn, flat } = this.foldNow()
    const eye = this.h.camera.position.clone().sub(this.h.obj.position)
    const from = turn.multiplyScalar(eye.dot(turn) < 0 ? -1 : 1)
    this.h.lookFrom(this.h.obj, from.addScaledVector(flat, 0.3).add(new T.Vector3(0, 0.35, 0)))
  }
  setAt(mm: number) {
    if (this.busy) return
    const [a, b] = this.span()
    this.s = between(a + mm, a + MIN_PIECE, b - MIN_PIECE)
    this.onPlace()
  }
  nudge(steps: number) {
    if (this.busy) return
    const [a, b] = this.span()
    this.s = between(this.snap(this.s + steps * this.step), a + MIN_PIECE, b - MIN_PIECE)
    this.onPlace()
  }
  /** The place moved: a bend already there is taken up again. */
  private onPlace() {
    if (this.tool !== 'bend') return this.show()
    const there = parseMods(this.h.item.id).bends.find((b) => Math.abs(b.at - this.s) < 2)
    if (there) {
      this.s = there.at
      this.way = Math.max(0, this.foldSides().indexOf(there.turn))
      if (!this.taken) this.deg = there.deg
      this.taken = true
    } else if (this.taken) {
      this.taken = false
      this.deg = 0
    }
    this.fold()
  }
  setDeg(deg: number) {
    if (this.busy || this.tool !== 'bend') return
    this.deg = between(Math.round(deg), -this.can.bend, this.can.bend)
    this.fold()
  }
  private fold() {
    const old = parseMods(this.h.item.id)
    const others = old.bends.filter((b) => Math.abs(b.at - this.s) >= 2)
    if (this.deg && others.length >= MAX_BENDS) {
      this.deg = 0
      this.h.tell(tr('งอได้ไม่เกิน {0} จุดต่อชิ้น', MAX_BENDS))
    }
    const sides = this.foldSides()
    this.mods = { ...old, bends: this.deg ? [...others, { at: this.s, deg: this.deg, turn: sides[this.way % sides.length] }] : others }
    const [a, b] = this.span(this.long)
    // the longer half stays where it is, joined to whatever it is joined to
    this.make(this.upperMoves() ? a + 0.5 : b - 0.5, 1)
  }
  private upperMoves() {
    const [a, b] = this.span(this.long)
    return this.s > (a + b) / 2
  }
  /** The fold as it stands in the room, seen from the half that stays. */
  private foldNow(): Fold {
    const [a, b] = this.span(this.long)
    const side = this.upperMoves() ? 1 : -1
    const sides = this.foldSides()
    const turn = sides[this.way % sides.length]
    const beside = between(this.s - side * 6, a, b)
    const { at, dir, q } = this.spot(beside)
    return {
      at: at.addScaledVector(dir, this.s - beside), flat: dir.multiplyScalar(side), turn: unit(turn).applyQuaternion(q), side,
      reach: side > 0 ? b - this.s : this.s - a, wide: this.wide(turn) + 14, deg: this.deg, max: this.can.bend,
    }
  }
  /** Called before every drawing. */
  beforeDraw() {
    this.joint.fit(this.h.camera, this.h.box.clientHeight)
  }
  /** One side of an own part (all sides with `keepRatio`), or the length of a shaft. */
  setSize(index: number, mm: number, keepRatio: boolean) {
    if (this.busy || this.tool !== 'size' || !(mm > 0)) return
    const base = this.h.base.size
    if (this.can.stretch === 'length') {
      const length = between(mm, 5, this.can.max!)
      const scale = [1, 1, 1] as Mods['scale']
      if (length > base[this.long]) scale[this.long] = length / base[this.long]
      this.mods = { scale, cut: length < base[this.long] - 0.05 ? { [this.long]: [0, length] } : {}, bends: [] }
      this.make(null, 1)
      return this.h.look(this.shown().obj)
    }
    const old = this.mods
    const by = between((mm / this.wide(index)) * old.scale[index], 0.05, 20) / old.scale[index]
    const ratio = [0, 1, 2].map((k) => (keepRatio || k === index ? by : 1))
    const cut: Mods['cut'] = {}
    for (const k of [0, 1, 2] as Axis[]) if (old.cut[k]) cut[k] = [old.cut[k]![0] * ratio[k], old.cut[k]![1] * ratio[k]]
    this.mods = { scale: old.scale.map((v, k) => between(v * ratio[k], 0.05, 20)) as Mods['scale'], cut, bends: old.bends.map((b) => ({ ...b, at: b.at * ratio[this.long] })) }
    this.make(null, 1)
    this.h.look(this.shown().obj)
  }

  // ── picking on the part ──
  /** The pointer is on the part (or already dragging): the line goes there, or the free end of a fold follows it. False = it is somewhere else. */
  point(ray: T.Raycaster, mouse: T.Vector2, start: boolean): boolean {
    if (this.busy || this.tool === 'size') return false
    const hit = ray.intersectObject(this.shown().obj, true)[0]
    if (start) {
      this.grip = hit ? 'slide' : null
      if (this.tool === 'bend') {
        this.grip = this.joint.under(mouse, this.h.camera, { w: this.h.box.clientWidth, h: this.h.box.clientHeight }) ?? this.grip
        if (this.grip === 'pull') this.joint.hold(mouse, this.h.camera)
      }
    }
    if (!this.grip) return false
    if (this.press) {
      const { w, h } = { w: this.h.box.clientWidth / 2, h: this.h.box.clientHeight / 2 }
      if (Math.hypot((mouse.x - this.press.mouse.x) * w, (mouse.y - this.press.mouse.y) * h) < 6) return true
      this.joint.hold(this.press.mouse, this.h.camera, this.press.hit)
      this.press = null
      this.grip = 'pull'
    }
    if (this.grip === 'pull') {
      const deg = start ? this.deg : this.joint.pull(mouse, this.h.camera)
      if (deg !== this.deg) this.setDeg(deg)
      return true
    }
    const [a, b] = this.span()
    let best = { s: this.s, d: Infinity }
    const n = 160
    for (let i = 0; i <= n; i++) {
      const s = a + ((b - a) * i) / n
      const { at, dir } = this.spot(s)
      const d = hit ? Math.abs(hit.point.clone().sub(at).dot(dir)) + hit.point.distanceTo(at) * 0.05 : ray.ray.distanceToPoint(at)
      if (d < best.d) best = { s, d }
    }
    const beyond = (best.s - this.s) * (this.upperMoves() ? 1 : -1)
    if (start && hit && this.tool === 'bend' && !this.joint.under(mouse, this.h.camera, { w: this.h.box.clientWidth, h: this.h.box.clientHeight }) && beyond > 8) {
      this.press = { mouse: mouse.clone(), s: best.s, hit: hit.point.clone() }
      return true
    }
    this.goTo(best.s)
    return true
  }
  private goTo(at: number) {
    const s = this.snap(at)
    if (s === this.s) return
    this.s = s
    this.onPlace()
  }
  /** The pointer is up again. */
  release() {
    if (this.press) this.goTo(this.press.s)
    this.press = null
    this.grip = null
  }

  // ── drawing ──
  private shown() {
    return this.preview ?? { model: this.h.now, piece: this.h.item, obj: this.h.obj }
  }
  /** Where `s` is in the model now, and which way the part runs there. */
  private spot(s: number) {
    const { model, piece } = this.shown()
    const axis = this.axis
    const f = axis === this.long ? model.frameAt?.(s) : undefined
    const at = new T.Vector3()
    // what is left of the other axes has its middle at 0 of the changed part
    if (f) at.setComponent(axis, s - this.full[axis] / 2).applyQuaternion(f.q).add(f.p)
    else at.setComponent(axis, s - (this.span()[0] + this.span()[1]) / 2)
    const q = piece.q.clone().multiply(f?.q ?? new T.Quaternion())
    if (f) {
      // cut narrower or folded: the line sits on the material, not on the middle of the uncut part
      const box = new T.Vector3()
      for (const k of [0, 1, 2]) if (k !== axis && this.mods.cut[k as Axis]) box.setComponent(k, (this.mods.cut[k as Axis]![0] + this.mods.cut[k as Axis]![1] - this.full[k]) / 2)
      at.add(box.applyQuaternion(f.q))
    }
    return { at: at.applyQuaternion(piece.q).add(piece.p), dir: unit(axis).applyQuaternion(q), q }
  }
  private show() {
    this.line.visible = this.tool === 'cut' && !this.busy
    this.joint.show(this.tool === 'bend' && !this.busy ? this.foldNow() : null)
    const { at, q } = this.spot(this.s)
    const [u, v] = [(this.axis + 1) % 3, (this.axis + 2) % 3]
    this.line.position.copy(at)
    this.line.quaternion.copy(q).multiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(unit(u), unit(v), unit(this.axis))))
    this.line.scale.set(this.wide(u) + 14, this.wide(v) + 14, 1)
    this.h.draw()
    this.h.changed()
  }
  private drop() {
    const p = this.preview
    if (!p) return
    this.preview = null
    this.h.tint(p.obj, null)
    this.h.scene.remove(p.obj)
    p.model.scene.traverse((o) => (o as T.Mesh).geometry?.dispose())
    this.h.obj.visible = true
  }
  /** New preview from `mods`. `stay` = the place that keeps where it is; null = its middle does, and it stays off the floor. */
  private make(stay: number | null, ratio: number) {
    this.drop()
    const id = modsId(this.part.id, this.mods)
    if (id !== this.h.item.id) {
      const model = changeModel(this.h.base, { ...this.part, id })
      const obj = model.scene.clone()
      const { item, now } = this.h
      const still = { q: new T.Quaternion(), p: new T.Vector3() }
      const { p, q } = stay === null ? { p: item.p.clone(), q: item.q.clone() } : keepPlace(item, now.frameAt?.(stay) ?? still, model.frameAt!(stay * ratio))
      obj.position.copy(p)
      obj.quaternion.copy(q)
      obj.updateMatrixWorld(true)
      if (stay === null) {
        const low = (o: T.Object3D) => new T.Box3().setFromObject(o).min.y
        p.y += low(this.h.obj) - low(obj)
        obj.position.copy(p)
        obj.updateMatrixWorld(true)
      }
      this.h.tint(obj, 'selected')
      this.h.scene.add(obj)
      this.h.obj.visible = false
      this.preview = { model, piece: { id, p, q }, obj }
    }
    this.show()
  }

  // ── done ──
  async apply() {
    if (this.busy) return
    if (this.tool === 'cut') return this.cut()
    const p = this.preview
    if (!p) return
    this.busy = true
    this.show()
    const at = this.spot(this.s).at
    const piece = p.piece
    const folded = this.tool === 'bend'
    this.close()
    if (!(await this.h.finish([piece]))) return
    if (folded) shout(this.h, at, tr('กร๊อบ!'), 'bend')
  }

  private async cut() {
    const axis = this.axis
    const [a, b] = this.span()
    const { at, dir, q } = this.spot(this.s)
    const old = parseMods(this.h.item.id)
    const still = { q: new T.Quaternion(), p: new T.Vector3() }
    const pieces = ([[a, this.s], [this.s, b]] as [number, number][]).map(([from, to]) => {
      const mods: Mods = { ...old, cut: { ...old.cut, [axis]: [from, to] }, bends: axis === this.long ? old.bends.filter((x) => x.at > from + 1 && x.at < to - 1) : old.bends }
      const id = modsId(this.part.id, mods)
      const model = changeModel(this.h.base, { ...this.part, id })
      // the material beside the cut keeps its place
      const s = axis === this.long ? (from === this.s ? this.s + 0.2 : this.s - 0.2) : (this.span(this.long)[0] + this.span(this.long)[1]) / 2
      const pose = keepPlace(this.h.item, this.h.now.frameAt?.(s) ?? still, model.frameAt!(s))
      model.scene.traverse((o) => (o as T.Mesh).geometry?.dispose())
      return { id, ...pose }
    })
    this.busy = true
    this.show()
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
    const size = [u, v].map(this.wide)
    const sides = [u, v].map((k) => unit(k).applyQuaternion(q))
    await sawThrough(this.h, { at, dir, sides, size }, async () => {
      this.close()
      return this.h.finish(pieces)
    })
  }

  close() {
    this.drop()
    this.h.scene.remove(this.line)
    this.joint.dispose()
    this.sheet.geometry.dispose()
    ;(this.sheet.material as T.Material).dispose()
    this.edge.geometry.dispose()
    ;(this.edge.material as T.Material).dispose()
  }
}

const toolsOf = (a: Allowed): ShopTool[] => [...(a.cut.length ? ['cut' as const] : []), ...(a.bend ? ['bend' as const] : []), ...(a.stretch ? ['size' as const] : [])]
/** What the bench can do with a part; null = nothing. */
export function shopTools(part: VexPart | undefined, size: number[] | undefined): ShopTool[] | null {
  const tools = part && size ? toolsOf(allowedFor(part, size)) : []
  return tools.length ? tools : null
}
