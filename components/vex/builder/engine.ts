// components/vex/builder/engine.ts — the 3D side of the builder: scene, pointer, joining, undo. No React.
// The model is a plain list of placed parts; every change replaces the list, so undo = the previous list.
// What is being placed (a new part, or picked-up ones) is the "ghost": one rigid group with its own joints.
// Guide mode only moves the drawn copies: the model itself is never touched by it.

import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { overlaps, type Solid } from '@/lib/vex/collide'
import { planGuide, type GuideStep } from '@/lib/vex/guide'
import { loadPartModel, type PartModel } from '@/lib/vex/part-model'
import type { BuildData, VexPart } from '@/lib/vex/parts'
import { familyOf, isJoined, joinMode, jointSegment, moveJoint, pullIn, rankJoints, restingQuat, SLIDE_STEP, solveJoin, type Joint, type JoinMode } from '@/lib/vex/snap'

interface Placed {
  uid: number
  id: string
  p: T.Vector3
  q: T.Quaternion
}
interface Shown {
  item: Placed
  obj: T.Group
  joints: Joint[]
  radius: number
}
interface GhostPart {
  id: string
  p: T.Vector3
  q: T.Quaternion
}
interface Ghost {
  parts: GhostPart[]
  joints: Joint[]
  /** eight box corners per part, to stand the group on the floor */
  corners: T.Vector3[]
  obj: T.Group
  base: T.Quaternion
  roll: number
  slide: number
  pick: number
  target: { joint: Joint; at: number; near: Joint[] } | null
  floor: T.Vector3
  /** height of its lowest point when it is not joined to anything */
  lift: number
  /** parts taken out of the model while they are moved */
  moving: number[]
  mode: JoinMode | null
  options: number
  /** the part of the model it runs into where it is now */
  blocked: string | null
  /** what `blocked` was worked out for */
  checked: string
  /** joints of this part for the target it was last held at, the ones that do not run into anything first */
  order: { key: string; list: Joint[] } | null
}

interface Guide {
  steps: GuideStep[]
  /** uid per index used in the steps */
  uids: number[]
  /** steps in place; the parts of steps[at] float beside their spot */
  at: number
  lines: T.LineSegments
  /** running animation */
  frame: number
  finish: (() => void) | null
}

export interface BuilderState {
  count: number
  selected: number[]
  selectedIds: string[]
  placing: { ids: string[]; moving: boolean; joined: JoinMode | null; options: number; pick: number; lift: number; blocked: string | null } | null
  canUndo: boolean
  canRedo: boolean
  loading: boolean
  /** goes up with every change of the model itself */
  revision: number
  /** take-apart guide: `at` of `total` steps are in place, `parts` = the ones floating */
  guide: { at: number; total: number; parts: string[] } | null
}

const GUIDE_MS = 650
const FLOOR_STEP = 6.35
const CELL = 12.7
const REACH_PX = 30
const REACH_MM = 9
const REACH_OWN_MM = 60
const HISTORY = 100
/** While the pointer moves, looking for overlaps may take this long (ms); the drop itself always checks everything. */
const CHECK_MS = 40
/** Joints tried to find one that does not run into anything */
const TRY_JOINTS = 6
/** An arrow key goes through a part that is in the way when there is room within this many steps */
const MAX_HOP = 60
/** Bend in real life, so their stiff CAD shape says nothing */
const SOFT = /Belt|Band|Rope|Chain|Tread|Cable|Tire|Tubing|Hose/

const cssColor = (name: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/)
  return new T.Color(`hsl(${v.join(', ')})`)
}

export class BuilderEngine {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(35, 1, 1, 20000)
  private orbit: OrbitControls
  /** arrows on the selected parts: drag one to move them along it */
  private arrows: TransformControls
  private handle = new T.Object3D()
  private drag: { from: T.Vector3; low: number; by: T.Vector3 } | null = null
  private ray = new T.Raycaster()
  private floorPlane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  private grid: T.GridHelper
  private dots: T.Points
  private marker: T.Mesh
  private shown = new Map<number, Shown>()
  private models = new Map<string, PartModel>()
  private items: Placed[] = []
  private past: Placed[][] = []
  private future: Placed[][] = []
  private selected = new Set<number>()
  private ghost: Ghost | null = null
  private nextUid = 1
  private frame = 0
  private loading = 0
  private revision = 0
  private ticket = 0
  private down: { x: number; y: number; id: number } | null = null
  private touches = 0
  private pointer: { x: number; y: number } | null = null
  private highlight: T.Color
  private alarm: T.Color
  private watcher: ResizeObserver
  private dead = false
  private guide: Guide | null = null
  private told = ''
  private triangles = new Map<string, Float32Array>()

  constructor(
    private box: HTMLElement,
    private catalog: Map<string, VexPart>,
    private onState: (s: BuilderState) => void,
    private onError: (message: string) => void,
  ) {
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    const el = this.renderer.domElement
    box.append(el)
    this.highlight = cssColor('--primary')
    this.alarm = cssColor('--destructive')

    this.scene.add(new T.HemisphereLight('#ffffff', '#9aa3b5', 2.1))
    const key = new T.DirectionalLight('#ffffff', 2.4)
    key.position.set(1, 2, 1.5)
    const fill = new T.DirectionalLight('#ffffff', 0.8)
    fill.position.set(-2, -0.5, -1)
    this.camera.add(key, fill)
    this.scene.add(this.camera)

    const line = cssColor('--border')
    this.grid = new T.GridHelper(CELL * 60, 60, line, line)
    this.grid.position.y = -0.2
    this.scene.add(this.grid)

    this.dots = new T.Points(
      new T.BufferGeometry(),
      new T.PointsMaterial({ color: this.highlight, size: 6, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.55 }),
    )
    this.dots.frustumCulled = false
    this.dots.renderOrder = 9
    this.dots.visible = false
    this.marker = new T.Mesh(new T.TorusGeometry(3.4, 0.5, 8, 32), new T.MeshBasicMaterial({ color: this.highlight, depthTest: false, transparent: true }))
    this.marker.renderOrder = 10
    this.marker.visible = false
    this.scene.add(this.dots, this.marker)

    // Before the orbit: a pointer that lands on an arrow must not turn the camera
    this.arrows = new TransformControls(this.camera, el)
    this.arrows.setSize(0.75)
    this.arrows.setTranslationSnap(SLIDE_STEP.iq)
    const helper = this.arrows.getHelper()
    const planes: T.Object3D[] = []
    helper.traverse((o) => { if (['XY', 'YZ', 'XZ', 'XYZ'].includes(o.name)) planes.push(o) })
    planes.forEach((o) => o.removeFromParent())
    this.scene.add(this.handle, helper)
    this.arrows.addEventListener('change', this.draw)
    this.arrows.addEventListener('dragging-changed', (e) => { this.orbit.enabled = !e.value })
    this.arrows.addEventListener('mouseDown', this.startDrag)
    this.arrows.addEventListener('objectChange', this.dragTo)
    this.arrows.addEventListener('mouseUp', this.endDrag)

    this.orbit = new OrbitControls(this.camera, el)
    this.orbit.addEventListener('change', this.draw)
    this.orbit.maxDistance = 6000
    this.orbit.minDistance = 25
    this.orbit.zoomToCursor = true

    el.addEventListener('pointerdown', this.onDown)
    el.addEventListener('pointermove', this.onMove)
    el.addEventListener('pointerup', this.onUp)
    el.addEventListener('pointercancel', this.onCancel)
    this.watcher = new ResizeObserver(this.resize)
    this.watcher.observe(box)
    this.resize()
    this.fit()
    this.emit()
  }

  dispose() {
    this.dead = true
    cancelAnimationFrame(this.frame)
    if (this.guide) cancelAnimationFrame(this.guide.frame)
    this.guide?.lines.geometry.dispose()
    this.watcher.disconnect()
    this.arrows.detach()
    this.arrows.dispose()
    this.orbit.dispose()
    this.shown.forEach((s) => this.tint(s.obj, null))
    if (this.ghost) this.tint(this.ghost.obj, null)
    this.grid.dispose()
    this.dots.geometry.dispose()
    this.marker.geometry.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  // ── drawing ──
  private draw = () => {
    if (this.frame || this.dead) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.renderer.render(this.scene, this.camera)
    })
  }

  private resize = () => {
    const w = this.box.clientWidth
    const h = this.box.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.render(this.scene, this.camera) // at once: setSize blanked the canvas
  }

  /** Camera back to a view of the whole model. `room` = distance factor, `lift` = how far above the middle it sits (share of its radius). */
  fit(room = this.guide ? 1.45 : 1.1, lift = this.guide ? 0.4 : 0) {
    const box = new T.Box3()
    this.shown.forEach((s) => box.expandByObject(s.obj))
    if (box.isEmpty()) box.set(new T.Vector3(-70, 0, -70), new T.Vector3(70, 20, 70))
    const ball = box.getBoundingSphere(new T.Sphere())
    const half = (this.camera.fov / 2) * (Math.PI / 180)
    const dist = Math.max(60, (ball.radius / Math.sin(half) / Math.min(1, this.camera.aspect)) * room)
    ball.center.y -= ball.radius * lift
    this.orbit.target.copy(ball.center)
    this.camera.position.copy(ball.center).add(new T.Vector3(0.6, 0.75, 0.9).normalize().multiplyScalar(dist))
    this.orbit.update()
    this.draw()
  }

  /** Small JPEG of the whole model from the standard side, for the list of saved models. */
  snapshot(): string | null {
    if (!this.items.length || !this.box.clientWidth) return null
    const eye = this.camera.position.clone()
    const target = this.orbit.target.clone()
    const lit = Array.from(this.selected)
    this.select([], true)
    this.fit(0.92, 0)
    this.shoot()
    const from = this.renderer.domElement
    const w = Math.min(from.width, from.height * (4 / 3))
    const h = w * 0.75
    const small = document.createElement('canvas')
    small.width = 400
    small.height = 300
    const ctx = small.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(from, (from.width - w) / 2, (from.height - h) / 2, w, h, 0, 0, 400, 300)
    this.select(lit, true)
    this.camera.position.copy(eye)
    this.orbit.target.copy(target)
    this.orbit.update()
    this.draw()
    return small.toDataURL('image/jpeg', 0.82)
  }

  /** PNG of the model on its own (no grid, no part in hand). */
  picture(): string {
    this.shoot()
    const url = this.renderer.domElement.toDataURL('image/png')
    this.draw()
    return url
  }

  /** One frame of the bare model on white; the next draw() brings the rest back. */
  private shoot() {
    const hidden = [this.grid, this.dots, this.marker, this.arrows.getHelper(), ...(this.ghost ? [this.ghost.obj] : [])]
    const was = hidden.map((o) => o.visible)
    hidden.forEach((o) => (o.visible = false))
    const back = this.scene.background
    this.scene.background = new T.Color('#ffffff')
    this.renderer.render(this.scene, this.camera)
    this.scene.background = back
    hidden.forEach((o, i) => (o.visible = was[i]))
  }

  /** Own materials for a lit-up or see-through copy; null puts the shared ones back. */
  private tint(obj: T.Object3D, look: 'selected' | 'ghost' | 'blocked' | 'guide' | null) {
    obj.traverse((o) => {
      const mesh = o as T.Mesh
      if (!mesh.isMesh) return
      const shared: T.MeshStandardMaterial = mesh.userData.shared ?? (mesh.material as T.MeshStandardMaterial)
      if (mesh.userData.shared) (mesh.material as T.Material).dispose()
      if (!look) {
        mesh.material = shared
        delete mesh.userData.shared
        return
      }
      mesh.userData.shared = shared
      const m = shared.clone()
      m.emissive.copy(look === 'blocked' ? this.alarm : this.highlight)
      m.emissiveIntensity = look === 'blocked' ? 0.7 : look === 'selected' ? 0.45 : look === 'guide' ? 0.12 : 0.2
      if (look === 'ghost' || look === 'blocked') {
        m.transparent = true
        m.opacity = 0.8
      }
      mesh.material = m
    })
  }

  // ── model ──
  /** Load a part before it is asked for, so taking it is instant. */
  prefetch(id: string) {
    const part = this.catalog.get(id)
    if (part && !this.models.has(id)) loadPartModel(part).then((m) => this.models.set(id, m), () => {})
  }

  private async need(ids: string[]) {
    const missing = Array.from(new Set(ids)).filter((id) => !this.models.has(id))
    if (!missing.length) return
    this.loading++
    this.emit()
    try {
      const found = await Promise.all(
        missing.map((id) => {
          const part = this.catalog.get(id)
          if (!part) throw new Error(`ไม่พบชิ้นส่วน ${id} ในคลัง`)
          return loadPartModel(part)
        }),
      )
      found.forEach((m) => this.models.set(m.part.id, m))
    } finally {
      this.loading--
      if (!this.dead) this.emit()
    }
  }

  private sync() {
    const keep = new Set(this.items.map((i) => i.uid))
    this.shown.forEach((s, uid) => {
      if (keep.has(uid)) return
      this.tint(s.obj, null)
      this.scene.remove(s.obj)
      this.shown.delete(uid)
    })
    for (const item of this.items) {
      const old = this.shown.get(item.uid)
      if (old && old.item === item) continue
      const model = this.models.get(item.id)
      if (!model) continue
      const obj = old?.obj ?? model.scene.clone()
      obj.position.copy(item.p)
      obj.quaternion.copy(item.q)
      obj.updateMatrixWorld(true)
      if (!old) {
        obj.userData = { uid: item.uid }
        this.scene.add(obj)
      }
      this.shown.set(item.uid, {
        item,
        obj,
        joints: model.joints.map((j) => moveJoint(j, item.p, item.q)),
        radius: Math.hypot(...model.size) / 2,
      })
    }
    this.selected.forEach((uid) => keep.has(uid) || this.selected.delete(uid))
    this.placeArrows()
    this.draw()
  }

  private commit(items: Placed[]) {
    this.past = [...this.past, this.items].slice(-HISTORY)
    this.future = []
    this.items = items
    this.revision++
    this.sync()
    this.emit()
  }

  /** Tell the page, but only when something it shows has changed (the pointer moves far more often than that). */
  private emit() {
    const g = this.ghost
    const now: BuilderState = {
      count: this.items.length,
      selected: Array.from(this.selected),
      selectedIds: this.items.filter((i) => this.selected.has(i.uid)).map((i) => i.id),
      placing: g && { ids: g.parts.map((p) => p.id), moving: g.moving.length > 0, joined: g.mode, options: g.options, pick: g.options ? ((g.pick % g.options) + g.options) % g.options : 0, lift: Math.round(g.lift), blocked: g.blocked && (this.catalog.get(g.blocked)?.name ?? g.blocked) },
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      loading: this.loading > 0,
      revision: this.revision,
      guide: this.guide && { at: this.guide.at, total: this.guide.steps.length, parts: this.floating().map((m) => this.shown.get(this.guide!.uids[m.part])!.item.id) },
    }
    const text = JSON.stringify(now)
    if (text === this.told) return
    this.told = text
    this.onState(now)
  }

  data(): BuildData {
    const n = (v: number) => Math.round(v * 1e5) / 1e5
    return {
      v: 1,
      parts: this.items.map(({ id, p, q }) => ({ id, p: [n(p.x), n(p.y), n(p.z)], q: [n(q.x), n(q.y), n(q.z), n(q.w)] })),
    }
  }

  /** Replace the whole model (open, new). Not undoable. False = it could not be loaded, the old model stays. */
  async open(data: BuildData): Promise<boolean> {
    const mine = ++this.ticket
    try {
      await this.need(data.parts.map((p) => p.id))
    } catch (e) {
      this.onError(e instanceof Error ? e.message : 'เปิดโมเดลไม่สำเร็จ')
      return false
    }
    if (this.dead || mine !== this.ticket) return false
    this.stopGuide()
    this.dropGhost()
    this.selected.clear()
    this.items = data.parts.map((p) => ({ uid: this.nextUid++, id: p.id, p: new T.Vector3(...p.p), q: new T.Quaternion(...p.q).normalize() }))
    this.past = []
    this.future = []
    this.sync()
    this.fit()
    this.emit()
    return true
  }

  undo() {
    if (this.guide) return
    this.cancel()
    const last = this.past.pop()
    if (!last) return
    this.future.push(this.items)
    this.restore(last)
  }

  redo() {
    if (this.guide) return
    this.cancel()
    const next = this.future.pop()
    if (!next) return
    this.past.push(this.items)
    this.restore(next)
  }

  private restore(items: Placed[]) {
    this.items = items
    this.revision++
    this.select([])
    this.sync()
    this.emit()
  }

  // ── selection ──
  private select(uids: number[], quiet = false) {
    this.selected.forEach((uid) => {
      const s = this.shown.get(uid)
      if (s && !uids.includes(uid)) this.tint(s.obj, null)
    })
    uids.forEach((uid) => {
      const s = this.shown.get(uid)
      if (s && !this.selected.has(uid)) this.tint(s.obj, 'selected')
    })
    this.selected = new Set(uids)
    this.placeArrows()
    if (quiet) return
    this.draw()
    this.emit()
  }

  clearSelection() {
    this.select([])
  }

  selectAll() {
    if (this.guide) return
    this.cancel()
    this.select(this.items.map((i) => i.uid))
  }

  /** Grow the selection to everything joined to it. */
  selectJoined() {
    this.select(this.joinedTo(Array.from(this.selected)))
  }

  private joinedTo(uids: number[]) {
    const seen = new Set(uids)
    const todo = Array.from(seen)
    while (todo.length) {
      const a = this.shown.get(todo.pop()!)
      if (!a) continue
      this.shown.forEach((b, uid) => {
        if (seen.has(uid) || a.item.p.distanceTo(b.item.p) > a.radius + b.radius + 2) return
        if (!a.joints.some((x) => b.joints.some((y) => isJoined(x, y)))) return
        seen.add(uid)
        todo.push(uid)
      })
    }
    return Array.from(seen)
  }

  // ── arrows ──
  private placeArrows() {
    if (this.drag) return
    if (!this.selected.size || this.ghost || this.guide) {
      this.arrows.detach()
      return
    }
    const box = new T.Box3()
    this.selected.forEach((uid) => box.expandByObject(this.shown.get(uid)!.obj))
    box.getCenter(this.handle.position)
    this.handle.updateMatrixWorld()
    this.arrows.attach(this.handle)
  }

  /** Lowest point of these placed parts. */
  private lowest(uids: Iterable<number>) {
    const box = new T.Box3()
    for (const uid of Array.from(uids)) box.expandByObject(this.shown.get(uid)!.obj)
    return box.min.y
  }

  private startDrag = () => {
    this.drag = { from: this.handle.position.clone(), low: this.lowest(this.selected), by: new T.Vector3() }
  }

  private dragTo = () => {
    const d = this.drag
    if (!d) return
    d.by.copy(this.handle.position).sub(d.from)
    d.by.y = Math.max(d.by.y, Math.min(0, -d.low)) // not through the floor
    const joint = this.pull(d.by)
    this.selected.forEach((uid) => {
      const s = this.shown.get(uid)!
      s.obj.position.copy(s.item.p).add(d.by)
    })
    this.marker.visible = !!joint
    if (joint) {
      this.marker.position.copy(jointSegment(joint)[0])
      this.marker.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), joint.n)
    }
    this.draw()
  }

  private endDrag = () => {
    const d = this.drag
    this.drag = null
    this.marker.visible = false
    if (d && d.by.length() > 0.01) {
      const wall = this.wallFor(d.by)
      if (!wall) this.shift(d.by)
      else {
        this.selected.forEach((uid) => {
          const s = this.shown.get(uid)!
          s.obj.position.copy(s.item.p)
        })
        this.tellBlocked(wall)
        this.placeArrows()
      }
    } else this.placeArrows()
    this.draw()
  }

  /** Selected parts moved by `by`: when a joint comes close to one that fits, `by` is changed so they meet. Returns that joint. */
  private pull(by: T.Vector3): Joint | null {
    let best: { gap: T.Vector3; joint: Joint; score: number } | null = null
    const moved = new T.Vector3()
    this.selected.forEach((uid) => {
      const a = this.shown.get(uid)!
      moved.copy(a.item.p).add(by)
      this.shown.forEach((b, other) => {
        if (this.selected.has(other) || moved.distanceTo(b.item.p) > a.radius + b.radius + 12) return
        for (const x of a.joints) {
          const mine = { ...x, p: x.p.clone().add(by) }
          for (const y of b.joints) {
            const gap = pullIn(mine, y)
            if (!gap) continue
            const score = gap.length() + (joinMode(x, y) === 'flush' ? 5 : 0)
            if (!best || score < best.score) best = { gap, joint: y, score }
          }
        }
      })
    })
    const found = best as { gap: T.Vector3; joint: Joint } | null
    if (found) by.add(found.gap)
    return found?.joint ?? null
  }

  private shift(by: T.Vector3) {
    this.commit(this.items.map((i) => (this.selected.has(i.uid) ? { ...i, p: i.p.clone().add(by) } : i)))
  }

  // ── overlaps ──
  /** First part of the model these ones run into (its catalogue id), or null. `until` = give up then (performance.now()). */
  private wall(parts: { id: string; p: T.Vector3; q: T.Quaternion }[], skip: Set<number>, until = Infinity): string | null {
    for (const part of parts) {
      const mine = this.catalog.get(part.id)
      const model = this.models.get(part.id)
      if (!mine || !model || SOFT.test(mine.name)) continue
      const radius = Math.hypot(...model.size) / 2
      let solid: Solid | null = null
      for (const [uid, s] of Array.from(this.shown)) {
        const gap = s.item.p.distanceTo(part.p)
        if (skip.has(uid) || gap > s.radius + radius) continue
        const other = this.catalog.get(s.item.id)
        if (!other || SOFT.test(other.name)) continue
        // teeth of two gears reach into each other, turned or not
        if (mine.c === 'gear' && other.c === 'gear' && gap > 0.6 * Math.max(...model.size, ...this.models.get(other.id)!.size) * 0.5) continue
        if (performance.now() > until) return null
        solid ??= { p: part.p, q: part.q, joints: model.joints.map((j) => moveJoint(j, part.p, part.q)), tris: this.meshOf(part.id) }
        if (overlaps(solid, { p: s.item.p, q: s.item.q, joints: s.joints, tris: this.meshOf(s.item.id) })) return s.item.id
      }
    }
    return null
  }

  /** The same for the selected parts moved by `by`. */
  private wallFor(by: T.Vector3) {
    return this.wall(this.items.filter((i) => this.selected.has(i.uid)).map((i) => ({ ...i, p: i.p.clone().add(by) })), this.selected)
  }

  private tellBlocked(id: string) {
    this.onError(`วางตรงนี้ไม่ได้ ทับกับ ${this.catalog.get(id)?.name ?? 'ชิ้นอื่น'}`)
  }

  /** The parts in hand if they were dropped at p, q. */
  private dropped(p: T.Vector3, q: T.Quaternion) {
    return this.ghost!.parts.map((part) => ({ id: part.id, p: part.p.clone().applyQuaternion(q).add(p), q: q.clone().multiply(part.q).normalize() }))
  }

  private stepOf(id: string) {
    return SLIDE_STEP[familyOf(this.catalog.get(id)?.s ?? 'iq')]
  }

  remove() {
    if (this.guide) return
    if (this.ghost?.moving.length) {
      const gone = new Set(this.ghost.moving)
      this.dropGhost()
      this.commit(this.items.filter((i) => !gone.has(i.uid)))
      return
    }
    if (this.ghost) return this.cancel()
    if (!this.selected.size) return
    const gone = this.selected
    this.commit(this.items.filter((i) => !gone.has(i.uid)))
  }

  // ── the part in hand ──
  /** Start placing a new part from the list. */
  async take(id: string) {
    if (this.guide) return
    const mine = ++this.ticket
    try {
      await this.need([id])
    } catch (e) {
      this.onError(e instanceof Error ? e.message : 'โหลดชิ้นส่วนไม่สำเร็จ')
      return
    }
    if (this.dead || mine !== this.ticket) return
    const base = restingQuat(this.models.get(id)!.size)
    this.hold([{ id, p: new T.Vector3(), q: new T.Quaternion() }], base, [])
  }

  /** Pick the selected parts up (move), or carry a copy of them. */
  carry(copy: boolean) {
    if (this.guide) return
    const picked = this.items.filter((i) => this.selected.has(i.uid))
    if (!picked.length) return
    const lead = picked[0]
    const back = lead.q.clone().invert()
    const parts = picked.map((i) => ({ id: i.id, p: i.p.clone().sub(lead.p).applyQuaternion(back), q: back.clone().multiply(i.q) }))
    this.hold(parts, lead.q.clone(), copy ? [] : picked.map((i) => i.uid), Math.max(0, this.lowest(picked.map((i) => i.uid))))
  }

  private hold(parts: GhostPart[], base: T.Quaternion, moving: number[], lift = 0) {
    this.dropGhost()
    this.select([])
    const obj = new T.Group()
    const corners: T.Vector3[] = []
    const perPart = parts.map((part) => {
      const model = this.models.get(part.id)!
      const copy = model.scene.clone()
      copy.position.copy(part.p)
      copy.quaternion.copy(part.q)
      obj.add(copy)
      for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
        corners.push(new T.Vector3(x * model.size[0], y * model.size[1], z * model.size[2]).applyQuaternion(part.q).add(part.p))
      }
      return { ...part, radius: Math.hypot(...model.size) / 2, joints: model.joints.map((j) => moveJoint(j, part.p, part.q)) }
    })
    // Joints already used inside the group are not offered
    const used = new Set<Joint>()
    perPart.forEach((a, i) => {
      for (const b of perPart.slice(i + 1)) {
        if (a.p.distanceTo(b.p) > a.radius + b.radius + 2) continue
        for (const x of a.joints) for (const y of b.joints) if (isJoined(x, y)) used.add(x).add(y)
      }
    })
    const all = perPart.flatMap((p) => p.joints)
    const free = all.filter((j) => !used.has(j))
    this.tint(obj, 'ghost')
    this.scene.add(obj)
    moving.forEach((uid) => {
      const s = this.shown.get(uid)
      if (s) s.obj.visible = false
    })
    const start = moving.length ? this.shown.get(moving[0])!.item.p.clone() : this.orbit.target.clone()
    this.ghost = {
      parts, joints: free.length ? free : all, corners, obj, base, roll: 0, slide: 0, pick: 0,
      target: null, floor: start.setY(0), lift, moving, mode: null, options: 0, blocked: null, checked: '', order: null,
    }
    if (this.pointer) this.aim(this.pointer.x, this.pointer.y)
    else this.place()
  }

  private dropGhost() {
    const g = this.ghost
    if (!g) return
    this.tint(g.obj, null)
    this.scene.remove(g.obj)
    g.moving.forEach((uid) => {
      const s = this.shown.get(uid)
      if (s) s.obj.visible = true
    })
    this.ghost = null
    this.dots.visible = this.marker.visible = false
    this.draw()
  }

  /** Put it back / stop placing. */
  cancel() {
    this.ticket++
    if (!this.ghost) return
    this.dropGhost()
    this.emit()
  }

  /** Turn around the joint (or the upright axis on the floor), degrees. */
  turn(deg: number) {
    if (!this.ghost && this.selected.size) this.carryInPlace()
    const g = this.ghost
    if (!g) return
    if (g.target) g.roll += deg
    else g.base.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (deg * Math.PI) / 180))
    this.place()
  }

  /** Tip the part over: which side meets the target changes with it. */
  tip(axis: 'x' | 'z') {
    if (!this.ghost && this.selected.size) this.carryInPlace()
    const g = this.ghost
    if (!g) return
    g.base.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(axis === 'x' ? 1 : 0, 0, axis === 'z' ? 1 : 0), Math.PI / 2))
    g.pick = 0
    this.place()
  }

  private carryInPlace() {
    this.pointer = null
    this.carry(false)
  }

  /** In hand: along the joint, or up / down when it is not joined. Placed and selected: up / down. */
  slide(steps: number) {
    if (this.guide || this.drag) return
    const g = this.ghost
    if (!g) {
      const first = this.items.find((i) => this.selected.has(i.uid))
      if (!first) return
      const floor = Math.min(0, -this.lowest(this.selected))
      let wall: string | null = null
      for (let hop = 1; hop <= MAX_HOP; hop++) {
        const by = new T.Vector3(0, Math.max(steps * hop * this.stepOf(first.id), floor), 0)
        if (Math.abs(by.y) < 0.01) return
        const hit = this.wallFor(by)
        if (!hit) return this.shift(by)
        wall ??= hit
        if (by.y === floor) break
      }
      this.tellBlocked(wall!)
      return
    }
    if (g.target) g.slide += steps
    else g.lift = Math.max(0, g.lift + steps * this.stepOf(g.parts[0].id))
    this.place()
  }

  /** Join with the next / previous hole or peg of the part in hand. */
  nextJoint(step: number) {
    if (!this.ghost?.options) return
    this.ghost.pick += step
    this.place()
  }

  /** A part with several pegs (flange, corner connector) goes where most of them find a hole. */
  private mostPegsIn(list: Joint[]): Joint[] {
    const g = this.ghost!
    const { joint: target, at, near } = g.target!
    const pegs = g.joints.filter((j) => j.k === 2)
    if (target.k > 1 || pegs.length < 2) return list
    const holes = near.filter((j) => j.k < 2)
    const fits = new Map(list.map((joint) => {
      const pose = joint.k === 2 && solveJoin({ target, ghost: joint, base: g.base, roll: g.roll, slide: 0, at, near })
      if (!pose) return [joint, 0]
      const placed = pegs.map((j) => moveJoint(j, pose.p, pose.q))
      return [joint, placed.filter((p) => holes.some((h) => h.p.distanceTo(p.p) < 1 && isJoined(h, p))).length]
    }))
    return [...list].sort((a, b) => fits.get(b)! - fits.get(a)!)
  }

  /** The part's joints for this target, best first; one that would run into something waits behind the ones that do not. */
  private jointsFor(target: NonNullable<Ghost['target']>): Joint[] {
    const g = this.ghost!
    const j = target.joint
    const key = [...j.p.toArray(), ...j.n.toArray(), j.k, ...g.base.toArray(), g.roll].map((v) => v.toFixed(3)).join()
    if (g.order?.key === key) return g.order.list
    const list = this.mostPegsIn(rankJoints(j, g.joints, g.base))
    if (!list.length) return list
    const until = performance.now() + CHECK_MS
    const skip = new Set(g.moving)
    // one hole of every face first: when a hub or a rim is in the way, it is for all holes of that face
    const faces = new Map<string, Joint>()
    for (const x of list) {
      const face = [...x.n.toArray(), x.p.dot(x.n)].map((v) => v.toFixed(1)).join()
      if (!faces.has(face)) faces.set(face, x)
    }
    const tries = Array.from(new Set([list[0], ...Array.from(faces.values()).slice(0, TRY_JOINTS), ...list.slice(1, TRY_JOINTS)]))
    const free = tries.find((joint) => {
      const pose = solveJoin({ target: j, ghost: joint, base: g.base, roll: g.roll, slide: g.slide, at: target.at, near: target.near })
      return pose && performance.now() < until && !this.wall(this.dropped(pose.p, pose.q), skip, until)
    })
    g.order = { key, list: free ? [free, ...list.filter((x) => x !== free)] : list }
    return g.order.list
  }

  /** Where the ghost goes, from its target or the floor. */
  private place() {
    const g = this.ghost
    if (!g) return
    let p: T.Vector3 | null = null
    let q = g.base
    g.mode = null
    g.options = 0
    if (g.target) {
      const list = this.jointsFor(g.target)
      g.options = list.length
      const joint = list[((g.pick % list.length) + list.length) % list.length]
      const pose = joint && solveJoin({ target: g.target.joint, ghost: joint, base: g.base, roll: g.roll, slide: g.slide, at: g.target.at, near: g.target.near })
      if (pose) {
        p = pose.p
        q = pose.q
        g.mode = pose.mode
      }
    }
    if (!p) {
      const low = Math.min(...g.corners.map((c) => c.clone().applyQuaternion(q).y))
      const snap = (v: number) => Math.round(v / FLOOR_STEP) * FLOOR_STEP
      p = new T.Vector3(snap(g.floor.x), g.lift - low, snap(g.floor.z))
    }
    g.obj.position.copy(p)
    g.obj.quaternion.copy(q)
    g.obj.updateMatrixWorld(true)
    const spot = [...p.toArray(), ...q.toArray()].map((v) => v.toFixed(3)).join()
    if (spot !== g.checked) {
      g.checked = spot
      const was = g.blocked
      g.blocked = this.wall(this.dropped(p, q), new Set(g.moving), performance.now() + CHECK_MS)
      if (!was !== !g.blocked) this.tint(g.obj, g.blocked ? 'blocked' : 'ghost')
    }
    this.marker.visible = !!g.mode
    if (g.mode && g.target) {
      const j = g.target.joint
      this.marker.position.copy(j.k === 3 || j.k === 6 ? j.p.clone().addScaledVector(j.k === 3 ? j.n : j.u, g.target.at) : jointSegment(j)[0])
      this.marker.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), j.n)
    }
    this.draw()
    this.emit()
  }

  /** Drop the part in hand where it is shown. The hand is free again and the part is selected: move, turn or copy it from there. */
  confirm() {
    const g = this.ghost
    if (!g) return
    const root = g.obj
    const placed = this.dropped(root.position, root.quaternion).map((part, i) => ({ uid: g.moving[i] ?? this.nextUid++, ...part }))
    const same = (a: Placed, b: Placed) => a.id === b.id && a.p.distanceTo(b.p) < 0.2 && Math.abs(a.q.dot(b.q)) > 0.9999
    if (!g.moving.length && placed.every((n) => this.items.some((i) => same(i, n)))) {
      this.onError('มีชิ้นนี้อยู่ตรงนี้แล้ว')
      return
    }
    const moved = new Set(g.moving)
    const wall = this.wall(placed, moved)
    if (wall) return this.tellBlocked(wall)
    const joined = !!g.mode
    this.dropGhost()
    this.commit([...this.items.filter((i) => !moved.has(i.uid)), ...placed])
    // Joined underneath something that stands on the floor: the whole thing stands on the new part now
    const low = this.lowest(placed.map((i) => i.uid))
    if (joined && low < -0.3) {
      const up = new Set(this.joinedTo(placed.map((i) => i.uid)))
      this.items = this.items.map((i) => (up.has(i.uid) ? { ...i, p: i.p.clone().setY(i.p.y - low) } : i))
      this.sync()
    }
    this.select(placed.map((i) => i.uid))
  }

  // ── take-apart guide ──
  /** Triangles of a part, part space (guide and overlap check). */
  private meshOf(id: string): Float32Array {
    const known = this.triangles.get(id)
    if (known) return known
    const { scene } = this.models.get(id)!
    scene.updateMatrixWorld(true)
    const out: number[] = []
    const v = new T.Vector3()
    scene.traverse((o) => {
      const mesh = o as T.Mesh
      if (!mesh.isMesh) return
      const pos = mesh.geometry.getAttribute('position')
      const index = mesh.geometry.index
      const count = index ? index.count : pos.count
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
        out.push(v.x, v.y, v.z)
      }
    })
    const tris = new Float32Array(out)
    this.triangles.set(id, tris)
    return tris
  }

  /** Work out the steps and show the finished model. */
  startGuide() {
    if (this.guide || this.items.length < 2) return
    this.cancel()
    this.select([])
    const steps = planGuide(
      this.items.map((i) => ({ id: i.id, p: i.p, q: i.q, joints: this.shown.get(i.uid)!.joints, size: this.models.get(i.id)!.size, tris: this.meshOf(i.id) })),
    )
    const lines = new T.LineSegments(new T.BufferGeometry(), new T.LineDashedMaterial({ color: this.highlight, dashSize: 4, gapSize: 2.5, depthTest: false, transparent: true }))
    lines.renderOrder = 8
    lines.frustumCulled = false
    this.scene.add(lines)
    this.guide = { steps, uids: this.items.map((i) => i.uid), at: steps.length, lines, frame: 0, finish: null }
    this.fit()
    this.emit()
  }

  stopGuide() {
    const g = this.guide
    if (!g) return
    g.finish?.()
    this.float(0, false)
    this.guide = null
    this.scene.remove(g.lines)
    g.lines.geometry.dispose()
    ;(g.lines.material as T.Material).dispose()
    this.shown.forEach((s) => {
      s.obj.position.copy(s.item.p)
      s.obj.visible = true
    })
    this.draw()
    this.emit()
  }

  private floating() {
    return this.guide?.steps[this.guide.at] ?? []
  }

  /** Floating parts at `t` of their way out (0 = in place), with guide lines back to their spot. */
  private float(t: number, lit = true) {
    const g = this.guide!
    const points: number[] = []
    for (const m of this.floating()) {
      const s = this.shown.get(g.uids[m.part])
      if (!s) continue
      s.obj.visible = true
      s.obj.position.copy(s.item.p).addScaledVector(m.dir, m.dist * t)
      if (lit !== !!s.obj.userData.lit) {
        this.tint(s.obj, lit ? 'guide' : null)
        s.obj.userData.lit = lit
      }
      if (t > 0) for (const a of m.anchors) points.push(a.x, a.y, a.z, a.x + m.dir.x * m.dist * t, a.y + m.dir.y * m.dist * t, a.z + m.dir.z * m.dist * t)
    }
    g.lines.geometry.dispose()
    g.lines.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3))
    if (points.length) g.lines.computeLineDistances()
    g.lines.visible = points.length > 0
    this.draw()
  }

  private animate(from: number, to: number, done: () => void) {
    const g = this.guide!
    const finish = () => {
      cancelAnimationFrame(g.frame)
      g.finish = null
      this.float(to)
      done()
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
    g.finish = finish
    const start = performance.now()
    const tick = () => {
      const k = Math.min(1, (performance.now() - start) / GUIDE_MS)
      if (k === 1) return finish()
      this.float(from + (to - from) * (1 - (1 - k) ** 3))
      g.frame = requestAnimationFrame(tick)
    }
    tick()
  }

  /** One step: 1 = put the floating parts on, -1 = take the next ones off. */
  stepGuide(by: 1 | -1) {
    const g = this.guide
    if (!g) return
    g.finish?.()
    if (by === 1) {
      if (g.at >= g.steps.length) return
      this.animate(1, 0, () => this.showStep(g.at + 1))
    } else {
      if (g.at <= 1) return
      this.showStep(g.at - 1, 0)
      this.animate(0, 1, () => {})
    }
  }

  /** Jump: `at` steps in place, the next one floating at `t`. */
  showStep(at: number, t = 1) {
    const g = this.guide
    if (!g) return
    g.finish?.()
    this.float(0, false)
    g.at = Math.max(1, Math.min(g.steps.length, at))
    g.steps.forEach((step, i) => step.forEach((m) => {
      const s = this.shown.get(g.uids[m.part])
      if (s) s.obj.visible = i <= g.at
    }))
    this.float(t)
    this.emit()
  }

  // ── pointer ──
  private cast(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.ray.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera)
  }

  private hit(): { uid: number; distance: number } | null {
    const objs: T.Object3D[] = []
    const ball = new T.Sphere()
    this.shown.forEach((s) => {
      ball.set(s.item.p, s.radius)
      if (s.obj.visible && this.ray.ray.intersectsSphere(ball)) objs.push(s.obj)
    })
    const first = this.ray.intersectObjects(objs, true)[0]
    if (!first) return null
    let o: T.Object3D | null = first.object
    while (o && o.userData.uid === undefined) o = o.parent
    return o ? { uid: o.userData.uid, distance: first.distance } : null
  }

  /** A pin or screw already sits in this side of the hole: the next part goes on the pin, not in the hole. */
  private isFilled(hole: Joint) {
    if (hole.k === 6) return !hole.l && Array.from(this.shown.values()).some((s) => s.obj.visible && s.joints.some((j) => isJoined(j, hole)))
    if (hole.k > 1) return false
    for (const s of Array.from(this.shown.values())) {
      if (!s.obj.visible || s.item.p.distanceTo(hole.p) > s.radius + 1) continue
      if (s.joints.some((j) => j.k === 2 && j.p.distanceTo(hole.p) < 0.5 && j.n.dot(hole.n) < -0.99)) return true
    }
    return false
  }

  private aim(x: number, y: number) {
    const g = this.ghost
    if (!g) return
    this.cast(x, y)
    const ray = this.ray.ray
    const hit = this.hit()
    const pxPerMm = (d: number) => this.renderer.domElement.clientHeight / (2 * d * Math.tan((this.camera.fov / 2) * (Math.PI / 180)))
    const kinds = new Map<string, Joint>()
    g.joints.forEach((j) => kinds.set(`${j.f}${j.k}:${j.r.toFixed(1)}`, j))
    const mine = Array.from(kinds.values())
    const onRay = new T.Vector3()
    const onJoint = new T.Vector3()
    const ball = new T.Sphere()
    const dots: number[] = []
    let best: { joint: Joint; at: number; score: number } | null = null

    this.shown.forEach((s) => {
      ball.set(s.item.p, s.radius + REACH_MM * 2)
      if (!s.obj.visible || !ray.intersectsSphere(ball)) return
      for (const joint of s.joints) {
        const modes = mine.map((m) => joinMode(joint, m)).filter(Boolean)
        if (!modes.length) continue
        const [a, b] = jointSegment(joint)
        const own = hit?.uid === s.item.uid
        // a battery bay is as big as the part itself and often on the far side: pointing at the part is enough
        const away = Math.sqrt(ray.distanceSqToSegment(a, b, onRay, onJoint))
        const off = own && joint.k === 6 ? 0 : away
        const depth = onRay.distanceTo(ray.origin)
        // touching a screw's head means the screw, although its thread points away
        const facing = joint.k === 3 || joint.k >= 5 || (joint.k === 2 && own) || joint.n.dot(ray.direction) < 0.05
        if (facing && (own || off < 30)) dots.push(a.x, a.y, a.z)
        // pointing at the part itself: a real joint may be further off (few holes on a big part)
        const wide = own && facing && modes.some((m) => m !== 'flush') ? REACH_OWN_MM : 0
        if (off > Math.max(REACH_MM, wide, REACH_PX / pxPerMm(depth))) continue
        if (hit && !own && depth > hit.distance + 12) continue // behind another part
        if (this.isFilled(joint)) continue
        const score = off + (facing ? 0 : 12) + (modes.some((m) => m !== 'flush') ? 0 : 2.5) + (hit && !own ? 1 : 0) + depth * 0.02
        if (!best || score < best.score) best = { joint, at: joint.k === 3 || joint.k === 6 ? onJoint.clone().sub(joint.p).dot(joint.k === 3 ? joint.n : joint.u) : 0, score }
      }
    })

    const found = best as { joint: Joint; at: number } | null
    if (found) {
      if (g.target?.joint !== found.joint) g.slide = 0
      const reach = 60 + found.joint.l
      const near: Joint[] = []
      this.shown.forEach((s) => {
        if (s.obj.visible && s.item.p.distanceTo(found.joint.p) < s.radius + reach) near.push(...s.joints)
      })
      g.target = { ...found, near }
    } else {
      g.target = null
      this.floorPlane.constant = -g.lift
      const floor = ray.intersectPlane(this.floorPlane, new T.Vector3())
      if (floor && floor.length() < 5000) g.floor = floor
    }
    this.dots.geometry.dispose()
    this.dots.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(dots, 3))
    this.dots.visible = dots.length > 0
    this.place()
  }

  private queued = 0
  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    this.pointer = { x: e.clientX, y: e.clientY }
    if (e.buttons || this.queued || !this.ghost) return
    this.queued = requestAnimationFrame(() => {
      this.queued = 0
      if (this.pointer && !this.dead) this.aim(this.pointer.x, this.pointer.y)
    })
  }

  private onDown = (e: PointerEvent) => {
    this.touches++
    this.down = this.touches === 1 && e.button === 0 && !this.arrows.dragging ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null
  }

  private onCancel = () => {
    this.touches = Math.max(0, this.touches - 1)
    this.down = null
  }

  private onUp = (e: PointerEvent) => {
    const d = this.down
    this.onCancel()
    if (!d || d.id !== e.pointerId || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return
    if (this.ghost) {
      // Mouse: the part is already under the pointer → drop it. Finger: show it there first, the button drops it.
      if (e.pointerType !== 'mouse') return this.aim(e.clientX, e.clientY)
      if (this.queued) this.aim(e.clientX, e.clientY) // the last move is not drawn yet
      this.confirm()
      return
    }
    this.cast(e.clientX, e.clientY)
    const hit = this.hit()
    if (this.guide) {
      // a tapped part comes off (with everything that was put on after it)
      const part = hit ? this.guide.uids.indexOf(hit.uid) : -1
      const step = this.guide.steps.findIndex((s) => s.some((m) => m.part === part))
      if (step === this.guide.at) this.stepGuide(1)
      else if (step > 0) {
        this.showStep(step, 0)
        this.animate(0, 1, () => {})
      }
      return
    }
    if (!hit) return this.select([])
    const many = e.shiftKey || e.metaKey || e.ctrlKey
    if (!many) return this.select([hit.uid])
    this.select(this.selected.has(hit.uid) ? Array.from(this.selected).filter((u) => u !== hit.uid) : [...Array.from(this.selected), hit.uid])
  }
}
