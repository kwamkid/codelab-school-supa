// components/vex/builder/engine.ts — the 3D side of the builder: scene, pointer, joining, undo. No React.
// The model is a plain list of placed parts; every change replaces the list, so undo = the previous list.
// What is being placed (a new part, or picked-up ones) is the "ghost": one rigid group with its own joints.

import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { loadPartModel, type PartModel } from '@/lib/vex/part-model'
import { isPartColor, PART_COLORS, type BuildData, type PartColor, type VexPart } from '@/lib/vex/parts'
import { isJoined, joinMode, jointSegment, moveJoint, rankJoints, restingQuat, solveJoin, type Joint, type JoinMode } from '@/lib/vex/snap'

interface Placed {
  uid: number
  id: string
  c?: PartColor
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
  c?: PartColor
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
  /** parts taken out of the model while they are moved */
  moving: number[]
  mode: JoinMode | null
  options: number
}

export interface BuilderState {
  count: number
  selected: number[]
  selectedIds: string[]
  placing: { ids: string[]; moving: boolean; joined: JoinMode | null; options: number; pick: number; ready: boolean } | null
  /** colour of what is selected / in hand: null = its own, 'mixed' = several */
  color: PartColor | 'mixed' | null
  canPaint: boolean
  canUndo: boolean
  canRedo: boolean
  loading: boolean
  /** goes up with every change of the model itself */
  revision: number
}

const FLOOR_STEP = 6.35
const CELL = 12.7
const REACH_PX = 30
const REACH_MM = 9
const HISTORY = 100

const cssColor = (name: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/)
  return new T.Color(`hsl(${v.join(', ')})`)
}

export class BuilderEngine {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(35, 1, 1, 20000)
  private orbit: OrbitControls
  private ray = new T.Raycaster()
  private floorPlane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  private grid: T.GridHelper
  private dots: T.Points
  private marker: T.Mesh
  private shown = new Map<number, Shown>()
  private models = new Map<string, PartModel>()
  private paints = new Map<string, T.MeshStandardMaterial>()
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
  private watcher: ResizeObserver
  private dead = false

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
    this.watcher.disconnect()
    this.orbit.dispose()
    this.shown.forEach((s) => this.tint(s.obj, null))
    if (this.ghost) this.tint(this.ghost.obj, null)
    this.paints.forEach((m) => m.dispose())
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
    this.draw()
  }

  /** Camera back to a view of the whole model. */
  fit() {
    const box = new T.Box3()
    this.shown.forEach((s) => box.expandByObject(s.obj))
    if (box.isEmpty()) box.set(new T.Vector3(-70, 0, -70), new T.Vector3(70, 20, 70))
    const ball = box.getBoundingSphere(new T.Sphere())
    const half = (this.camera.fov / 2) * (Math.PI / 180)
    const dist = Math.max(60, (ball.radius / Math.sin(half) / Math.min(1, this.camera.aspect)) * 1.1)
    this.orbit.target.copy(ball.center)
    this.camera.position.copy(ball.center).add(new T.Vector3(0.6, 0.75, 0.9).normalize().multiplyScalar(dist))
    this.orbit.update()
    this.draw()
  }

  /** PNG of the model on its own (no grid, no part in hand). */
  picture(): string {
    const hidden = [this.grid, this.dots, this.marker, ...(this.ghost ? [this.ghost.obj] : [])]
    const was = hidden.map((o) => o.visible)
    hidden.forEach((o) => (o.visible = false))
    const back = this.scene.background
    this.scene.background = new T.Color('#ffffff')
    this.renderer.render(this.scene, this.camera)
    const url = this.renderer.domElement.toDataURL('image/png')
    this.scene.background = back
    hidden.forEach((o, i) => (o.visible = was[i]))
    this.draw()
    return url
  }

  /** Own materials for a lit-up or see-through copy; null puts the shared ones back. */
  private tint(obj: T.Object3D, look: 'selected' | 'painted' | 'ghost' | null) {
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
      m.emissive.copy(this.highlight)
      m.emissiveIntensity = look === 'selected' ? 0.45 : look === 'ghost' ? 0.2 : 0.06
      if (look === 'ghost') {
        m.transparent = true
        m.opacity = 0.8
      }
      mesh.material = m
    })
  }

  /** Chosen colour on one copy of a part. The copy must not be lit up (tint null) at that moment. */
  private paintCopy(obj: T.Object3D, id: string, c?: PartColor) {
    const own = this.models.get(id)?.paint
    if (!own) return
    let mat = own
    if (c) {
      const key = `${own.uuid}:${c}`
      mat = this.paints.get(key) ?? own.clone()
      mat.color.set(PART_COLORS[c].hex)
      this.paints.set(key, mat)
    }
    obj.traverse((o) => {
      const mesh = o as T.Mesh
      if (!mesh.isMesh || !(mesh.material === own || mesh.userData.painted)) return
      mesh.material = mat
      mesh.userData.painted = true
    })
  }

  /** Paint what is in hand or selected; undefined = back to the part's own colour. */
  paint(c?: PartColor) {
    const g = this.ghost
    if (g) {
      this.tint(g.obj, null)
      g.parts.forEach((part, i) => {
        if (!this.models.get(part.id)?.paint) return
        part.c = c
        this.paintCopy(g.obj.children[i], part.id, c)
      })
      this.tint(g.obj, 'ghost')
      this.draw()
      this.emit()
      return
    }
    const hits = (i: Placed) => this.selected.has(i.uid) && !!this.models.get(i.id)?.paint && i.c !== c
    if (!this.items.some(hits)) return
    this.commit(this.items.map((i) => (hits(i) ? { ...i, c } : i)))
    this.selected.forEach((uid) => {
      const s = this.shown.get(uid)
      if (s) this.tint(s.obj, 'painted') // a faint glow only, so the new colour can be judged
    })
    this.draw()
  }

  // ── model ──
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
        if (item.c) this.paintCopy(obj, item.id, item.c)
      } else if (old.item.c !== item.c) {
        this.tint(obj, null)
        this.paintCopy(obj, item.id, item.c)
        if (this.selected.has(item.uid)) this.tint(obj, 'selected')
      }
      this.shown.set(item.uid, {
        item,
        obj,
        joints: model.joints.map((j) => moveJoint(j, item.p, item.q)),
        radius: Math.hypot(...model.size) / 2,
      })
    }
    this.selected.forEach((uid) => keep.has(uid) || this.selected.delete(uid))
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

  private emit() {
    const g = this.ghost
    const inHand: { id: string; c?: PartColor }[] = (g ? g.parts : this.items.filter((i) => this.selected.has(i.uid))).filter((i) => this.models.get(i.id)?.paint)
    this.onState({
      color: inHand.every((i) => i.c === inHand[0].c) ? inHand[0]?.c ?? null : 'mixed',
      canPaint: inHand.length > 0,
      count: this.items.length,
      selected: Array.from(this.selected),
      selectedIds: this.items.filter((i) => this.selected.has(i.uid)).map((i) => i.id),
      placing: g && { ids: g.parts.map((p) => p.id), moving: g.moving.length > 0, joined: g.mode, options: g.options, pick: g.options ? ((g.pick % g.options) + g.options) % g.options : 0, ready: g.obj.visible },
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      loading: this.loading > 0,
      revision: this.revision,
    })
  }

  data(): BuildData {
    const n = (v: number) => Math.round(v * 1e5) / 1e5
    return {
      v: 1,
      parts: this.items.map(({ id, p, q, c }) => ({ ...(c && { c }), id, p: [n(p.x), n(p.y), n(p.z)], q: [n(q.x), n(q.y), n(q.z), n(q.w)] })),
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
    this.dropGhost()
    this.selected.clear()
    this.items = data.parts.map((p) => ({ uid: this.nextUid++, id: p.id, p: new T.Vector3(...p.p), q: new T.Quaternion(...p.q).normalize(), c: isPartColor(p.c) ? p.c : undefined }))
    this.past = []
    this.future = []
    this.sync()
    this.fit()
    this.emit()
    return true
  }

  undo() {
    this.cancel()
    const last = this.past.pop()
    if (!last) return
    this.future.push(this.items)
    this.restore(last)
  }

  redo() {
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
  private select(uids: number[]) {
    this.selected.forEach((uid) => {
      const s = this.shown.get(uid)
      if (s && !uids.includes(uid)) this.tint(s.obj, null)
    })
    uids.forEach((uid) => {
      const s = this.shown.get(uid)
      if (s && !this.selected.has(uid)) this.tint(s.obj, 'selected')
    })
    this.selected = new Set(uids)
    this.draw()
    this.emit()
  }

  clearSelection() {
    this.select([])
  }

  selectAll() {
    this.cancel()
    this.select(this.items.map((i) => i.uid))
  }

  /** Grow the selection to everything joined to it. */
  selectJoined() {
    const seen = new Set(this.selected)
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
    this.select(Array.from(seen))
  }

  remove() {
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
    const picked = this.items.filter((i) => this.selected.has(i.uid))
    if (!picked.length) return
    const lead = picked[0]
    const back = lead.q.clone().invert()
    const parts = picked.map((i) => ({ id: i.id, c: i.c, p: i.p.clone().sub(lead.p).applyQuaternion(back), q: back.clone().multiply(i.q) }))
    this.hold(parts, lead.q.clone(), copy ? [] : picked.map((i) => i.uid))
  }

  private hold(parts: GhostPart[], base: T.Quaternion, moving: number[]) {
    this.dropGhost()
    this.select([])
    const obj = new T.Group()
    const corners: T.Vector3[] = []
    const perPart = parts.map((part) => {
      const model = this.models.get(part.id)!
      const copy = model.scene.clone()
      copy.position.copy(part.p)
      copy.quaternion.copy(part.q)
      if (part.c) this.paintCopy(copy, part.id, part.c)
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
      target: null, floor: start.setY(0), moving, mode: null, options: 0,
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

  slide(steps: number) {
    if (!this.ghost?.target) return
    this.ghost.slide += steps
    this.place()
  }

  /** Join with the next / previous hole or peg of the part in hand. */
  nextJoint(step: number) {
    if (!this.ghost?.options) return
    this.ghost.pick += step
    this.place()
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
      const list = rankJoints(g.target.joint, g.joints, g.base)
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
      p = new T.Vector3(snap(g.floor.x), -low, snap(g.floor.z))
    }
    g.obj.position.copy(p)
    g.obj.quaternion.copy(q)
    g.obj.updateMatrixWorld(true)
    this.marker.visible = !!g.mode
    if (g.mode && g.target) {
      const j = g.target.joint
      this.marker.position.copy(j.k === 3 ? j.p.clone().addScaledVector(j.n, g.target.at) : jointSegment(j)[0])
      this.marker.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), j.n)
    }
    this.draw()
    this.emit()
  }

  /** Drop the part in hand where it is shown. New parts stay in hand for the next one. */
  confirm() {
    const g = this.ghost
    if (!g?.obj.visible) return
    const root = g.obj
    const placed = g.parts.map((part, i) => ({
      uid: g.moving[i] ?? this.nextUid++,
      id: part.id,
      c: part.c,
      p: part.p.clone().applyQuaternion(root.quaternion).add(root.position),
      q: root.quaternion.clone().multiply(part.q).normalize(),
    }))
    const same = (a: Placed, b: Placed) => a.id === b.id && a.p.distanceTo(b.p) < 0.2 && Math.abs(a.q.dot(b.q)) > 0.9999
    if (!g.moving.length && placed.every((n) => this.items.some((i) => same(i, n)))) {
      this.onError('มีชิ้นนี้อยู่ตรงนี้แล้ว')
      return
    }
    const moved = new Set(g.moving)
    if (moved.size) this.dropGhost()
    this.commit([...this.items.filter((i) => !moved.has(i.uid)), ...placed])
    if (moved.size) return this.select(placed.map((i) => i.uid))
    // next copy: off the joint just used, until the pointer moves
    g.target = null
    g.slide = 0
    g.obj.visible = false
    this.marker.visible = false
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
        const off = Math.sqrt(ray.distanceSqToSegment(a, b, onRay, onJoint))
        const depth = onRay.distanceTo(ray.origin)
        const own = hit?.uid === s.item.uid
        // touching a screw's head means the screw, although its thread points away
        const facing = joint.k === 3 || joint.k === 5 || (joint.k === 2 && own) || joint.n.dot(ray.direction) < 0.05
        if (facing && (own || off < 30)) dots.push(a.x, a.y, a.z)
        if (off > Math.max(REACH_MM, REACH_PX / pxPerMm(depth))) continue
        if (hit && !own && depth > hit.distance + 12) continue // behind another part
        if (this.isFilled(joint)) continue
        const score = off + (facing ? 0 : 12) + (modes.some((m) => m !== 'flush') ? 0 : 2.5) + (hit && !own ? 1 : 0) + depth * 0.02
        if (!best || score < best.score) best = { joint, at: joint.k === 3 ? onJoint.clone().sub(joint.p).dot(joint.n) : 0, score }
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
      const floor = ray.intersectPlane(this.floorPlane, new T.Vector3())
      if (floor && floor.length() < 5000) g.floor = floor
    }
    this.dots.geometry.dispose()
    this.dots.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(dots, 3))
    this.dots.visible = dots.length > 0
    g.obj.visible = true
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
    this.down = this.touches === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null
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
      const shown = this.ghost.obj.visible && e.pointerType === 'mouse'
      if (!shown) this.aim(e.clientX, e.clientY)
      else this.confirm()
      return
    }
    this.cast(e.clientX, e.clientY)
    const hit = this.hit()
    if (!hit) return this.select([])
    const many = e.shiftKey || e.metaKey || e.ctrlKey
    if (!many) return this.select([hit.uid])
    this.select(this.selected.has(hit.uid) ? Array.from(this.selected).filter((u) => u !== hit.uid) : [...Array.from(this.selected), hit.uid])
  }
}
