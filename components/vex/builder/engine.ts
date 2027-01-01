// components/vex/builder/engine.ts — the 3D side of the builder: scene, pointer, joining, undo. No React.
// The model is a plain list of placed parts; every change replaces the list, so undo = the previous list.
// What is being placed (a new part, or picked-up ones) is the "ghost": one rigid group with its own joints.
// Guide mode and motion mode only move the drawn copies: the model itself is never touched by them.
// A chain or belt is an item with `on` (the two wheels it runs over); its shape is made from where they are.

import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { overlaps, type Solid } from '@/lib/vex/collide'
import { planGuide, stagesOf, type GuideMove, type GuideStage } from '@/lib/vex/guide'
import { fitLoop, LOOPS, wheelAxis, type LoopFit, type LoopWheel } from '@/lib/vex/loops'
import { MotionSim, type Control, type DriveInfo, type MotionPiston } from '@/lib/vex/motion'
import { robotStats, type RobotStats, type StatsPart } from '@/lib/vex/stats'
import { Field } from './field'
import { LineShape } from './line-shape'
import { FloorGrid } from './floor-grid'
import { cloudOf, hugCorners, Space } from '@/lib/vex/route'
import { LoopShape } from './loop-shape'
import { baseOf } from '@/lib/vex/shape-mods'
import { shopTools, Workshop, type Piece, type ShopState, type ShopTool } from './workshop'
import { LINES, MAX_VIA, aroundOwn, cannotJoin, noPlug, plugAt, plugsFor, plugsOf, stockLength, linePath, stubOf, type LineEnd } from '@/lib/vex/lines'
import { CYLINDERS, checkAir } from '@/lib/vex/pneumatics'
import { loadPartModel, ROD, type PartModel } from '@/lib/vex/part-model'
import type { BuildData, PlacedPart, VexPart } from '@/lib/vex/parts'
import { familyOf, isJoined, joinMode, jointSegment, moveJoint, pullIn, rankJoints, restingQuat, SLIDE_STEP, solveJoin, type Joint, type JoinMode } from '@/lib/vex/snap'
import { raceModel, type RaceRobot } from '@/lib/vex/game/model'
import { racerOf } from '@/lib/vex/game/racer'
import { tr } from '@/lib/i18n'

interface Placed {
  uid: number
  id: string
  p: T.Vector3
  q: T.Quaternion
  /** chain or belt: uids of its two wheels */
  on?: [number, number]
  /** cable or tube: the plug on each of those parts, and what it is led over (`p` in the space of that part) */
  at?: [number, number]
  via?: { uid: number; p: T.Vector3 }[]
}
interface Shown {
  item: Placed
  /** drawn from the parts it is on: chain, belt, cable, tube */
  loop?: LoopShape | LineShape
  /** the way a line takes around the parts */
  route?: Route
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
  /** the screw it would go on has no thread left past what it already holds */
  full: boolean
  /** what `blocked` was worked out for */
  checked: string
  /** joints of this part for the target it was last held at, the ones that do not run into anything first */
  order: { key: string; list: Joint[] } | null
}

interface Guide {
  steps: GuideStage[]
  /** how far each part floats from its spot: parts that go on later wait further out */
  far: Map<GuideMove, number>
  /** uid per index used in the steps */
  uids: number[]
  /** steps in place; the parts of steps[at] float beside their spot */
  at: number
  lines: T.LineSegments
  /** running animation */
  frame: number
  finish: (() => void) | null
}

interface Motion {
  sim: MotionSim
  pistons: MotionPiston[]
  air: { name: string; missing: string[]; leaks: string[] }[]
  /** uid per part of the solver */
  uids: number[]
  /** chains and belts, in the solver's order */
  loops: number[]
  /** what is held down now: control number → way */
  held: Map<number, 1 | -1>
  steer: { ahead: number; left: number }
  /** controls that cannot go further that way */
  stuck: Map<number, 1 | -1>
  frame: number
  last: number
  eye: T.Vector3
  /** turned so far, as the camera has followed it */
  heading: number
  /** what the robot really does now: it takes a moment to follow `steer` */
  going: { ahead: number; left: number }
  /** top speed, mm/s and rad/s */
  top: { ahead: number; left: number }
  field: Field | null
  /** from the middle of the robot to its furthest corner, mm */
  reach: number
}

export interface BuilderState {
  count: number
  selected: number[]
  selectedIds: string[]
  placing: { ids: string[]; moving: boolean; joined: JoinMode | null; options: number; pick: number; lift: number; blocked: string | null; full: boolean } | null
  canUndo: boolean
  canRedo: boolean
  loading: boolean
  /** a wait worth showing: many parts on their way, or Preview getting ready · share done, 0 … 1 */
  wait: { for: 'parts' | 'preview' | 'guide'; done: number } | null
  /** 100 = the whole model fills the view */
  zoom: number
  /** goes up with every change of the model itself */
  revision: number
  /** take-apart guide: `at` of `total` steps are in place, `parts` = the ones floating */
  guide: { at: number; total: number; parts: string[] } | null
  /** motion mode: what the motors move */
  motion: { controls: (Pick<Control, 'kind' | 'motors' | 'train' | 'ratio' | 'rpm' | 'stroke'> & { group: number; stuck: 1 | -1 | 0 })[]; drive: DriveInfo | null; air: Motion['air'] } | null
  /** putting a chain or belt on: its part and how many wheels are picked */
  looping: { id: string; picked: number } | null
  /** laying a cable or tube: where it starts, how many points it is led over */
  wiring: { id: string; from: string | null; via: number } | null
  /** the one selected part is a cable or tube */
  line: LineInfo | null
  /** the two selected parts are wheels a chain or belt fits */
  canLoop: string | null
  /** the one selected part can be cut, bent or resized */
  canShop: ShopTool[] | null
  /** the bench: that part is being cut, bent or resized */
  shop: ShopState | null
}

export interface LineInfo {
  id: string
  from: string
  to: string
  /** cut length, mm, and the ready-made one that is long enough */
  need: number
  stock: number | null
  /** free ports the hub end can move to, and the one it is in */
  ports: { index: number; label: string }[]
  /** places it was pulled to */
  bends: number
  port: number
}

const GUIDE_MS = 650
/** sliding the view: 1 = the model stays under the pointer, owner wants it quicker */
const PAN_SPEED = 2
const CENTRE_MS = 320
/** how much of the view a close-up fills: the rest is under the tool bars */
const CLOSE_FILL = 0.68
const FRAME = new Set(['beam', 'plate', 'structure'])
/** The next part of a step starts when the one before is this far */
const GUIDE_LAG = 0.4
const ZOOM_MS = 180
/** A plug this close to the pointer is meant, px */
const PLUG_PX = 26
/** Driving in motion mode: mm and radians per second */
const DRIVE_MM_S = 420
const TURN_RAD_S = 1.7
const MAX_MM_S = 1500
const MAX_RAD_S = 3.2
/** ms per frame for looking whether moving parts bump */
const BUMP_MS = 4
/** From this many parts to fetch the wait is shown with how far it is. */
const MANY = 5
/** While getting ready: ms of work before the screen gets a turn. */
const SHARE_MS = 30
/** After the next picture is on the screen. */
const painted = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done, 0)))
/** Full speed after 1 / this seconds */
const PICKUP = 4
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
/** mm around a screw within which a nut ends */
const NUT_R = 7
/** mm of V5 screw that must still be free to take one more part */
const MIN_THREAD = 2
/** Bend in real life, so their stiff CAD shape says nothing */
const SOFT = /Belt|Band|Rope|Chain|Tread|Cable|Tire|Tubing|Hose/

const cssColor = (name: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return new T.Color(v.startsWith('#') ? v : `hsl(${v.split(/\s+/).join(', ')})`)
}

/** Round spot for the free plugs. */
function roundDot() {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const ctx = c.getContext('2d')!
  ctx.beginPath()
  ctx.arc(16, 16, 12, 0, Math.PI * 2)
  ctx.fillStyle = ctx.strokeStyle = '#fff'
  ctx.fill()
  return new T.CanvasTexture(c)
}

interface Route {
  /** the solid parts when it was found: only a change close to the line makes it look for a new way */
  among: Placed[]
  key: string
  /** the line as drawn then */
  path: T.Vector3[]
  points: { uid: number; p: T.Vector3 }[]
}

/** A bend under the pointer: `was` = the line before, `item` = as it is drawn now */
interface Bend {
  item: Placed
  was: Placed
  index: number
  /** not a bend yet: the line was taken between two */
  fresh: boolean
  at: T.Vector3
  from: { x: number; y: number }
  moved: boolean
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
  private grid: FloorGrid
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
  private wait: BuilderState['wait'] = null
  /** a template: look, turn and Preview, but nothing can be picked or moved */
  locked = false
  private revision = 0
  /** stats of the model as it is */
  private known: { at: number; stats: RobotStats | null } | null = null
  private ticket = 0
  private down: { x: number; y: number; id: number } | null = null
  private touches = 0
  private pointer: { x: number; y: number } | null = null
  private highlight: T.Color
  private alarm: T.Color
  private watcher: ResizeObserver
  private dead = false
  private guide: Guide | null = null
  private motion: Motion | null = null
  /** cutting, bending or resizing one part */
  bench: Workshop | null = null
  /** the pointer drags the cut line */
  private lining = false
  private looping: { id: string; first: number | null } | null = null
  /** cable or tube being laid */
  private wiring: { id: string; from: { uid: number; plug: number } | null; via: { uid: number; p: T.Vector3 }[] } | null = null
  /** a laid line being pulled to another place by the pointer */
  private bend: Bend | null = null
  /** free plugs while a line is laid; the bends of the selected line otherwise */
  private plugs: T.Points
  private hand = false
  private told = ''
  private space: { items: Placed[]; space: Space } | null = null
  private clouds = new Map<string, Float32Array>()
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
    this.grid = new FloorGrid(CELL, line)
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
    this.plugs = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ color: this.highlight, size: 12, sizeAttenuation: false, depthTest: false, transparent: true, map: roundDot() }))
    this.plugs.frustumCulled = false
    this.plugs.renderOrder = 9
    this.plugs.visible = false
    this.scene.add(this.dots, this.marker, this.plugs)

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
    this.orbit.panSpeed = PAN_SPEED

    el.addEventListener('pointerdown', this.onGrab, { capture: true }) // before the orbit, like the arrows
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
    this.bench?.close()
    cancelAnimationFrame(this.frame)
    if (this.guide) cancelAnimationFrame(this.guide.frame)
    this.guide?.lines.geometry.dispose()
    if (this.motion) cancelAnimationFrame(this.motion.frame)
    cancelAnimationFrame(this.zoomFrame)
    this.watcher.disconnect()
    this.arrows.detach()
    this.arrows.dispose()
    this.orbit.dispose()
    this.shown.forEach((s) => {
      this.tint(s.obj, null)
      s.loop?.dispose()
    })
    if (this.ghost) this.tint(this.ghost.obj, null)
    this.grid.dispose()
    this.dots.geometry.dispose()
    this.plugs.geometry.dispose()
    ;(this.plugs.material as T.PointsMaterial).map?.dispose()
    this.marker.geometry.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  // ── drawing ──
  private draw = () => {
    if (this.frame || this.dead) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.bench?.beforeDraw()
      this.renderer.render(this.scene, this.camera)
      const zoom = Math.round((this.whole / this.camera.position.distanceTo(this.orbit.target)) * 20) * 5
      if (zoom === this.zoomNow) return
      this.zoomNow = zoom
      this.emit()
    })
  }

  // ── zoom ──
  /** distance from which the whole model fills the view */
  private whole = 1
  private zoomNow = 100
  private zoomFrame = 0
  private zoomGoal = 0

  /** Closer (above 1) or further away, towards the middle of the view. */
  zoom(by: number) {
    const from = this.camera.position.distanceTo(this.orbit.target)
    const goal = (this.zoomFrame ? this.zoomGoal : from) / by
    this.heading = null
    this.zoomGoal = Math.min(this.orbit.maxDistance, Math.max(this.orbit.minDistance, goal))
    cancelAnimationFrame(this.zoomFrame)
    const start = performance.now()
    const tick = () => {
      const k = Math.min(1, (performance.now() - start) / ZOOM_MS)
      const { target } = this.orbit
      this.camera.position.sub(target).setLength(from + (this.zoomGoal - from) * (1 - (1 - k) ** 2)).add(target)
      this.orbit.update()
      this.draw()
      this.zoomFrame = k < 1 && !this.dead ? requestAnimationFrame(tick) : 0
    }
    tick()
  }

  /** The selected parts (or the whole model) in the middle of the view, from where the user looks now; turning goes around them from then on. Pressed again: close up, until they fill the view; once more: back out. */
  centre() {
    const picked = Array.from(this.selected).flatMap((uid) => this.shown.get(uid) ?? [])
    if (!picked.length) return this.fit()
    const ball = new T.Box3()
    picked.forEach((s) => ball.expandByObject(s.obj))
    const { center, radius } = ball.getBoundingSphere(new T.Sphere())
    const { target } = this.orbit
    const from = { target: target.clone(), at: this.camera.position.clone() }
    const half = Math.atan(Math.tan((this.camera.fov / 2) * (Math.PI / 180)) * Math.min(0.6, this.camera.aspect))
    const far = Math.max(90, (radius / Math.sin(half)) * 1.6)
    const way = from.at.clone().sub(from.target).normalize()
    const close = this.closeTo(picked, center, way)
    // where the view is, or is still flying to when the button is pressed twice quickly
    const now = this.heading ?? { target: from.target, away: from.at.distanceTo(from.target) }
    const away = now.target.distanceTo(center) < 0.5 && now.away > close * 1.05 ? close : far
    const to = way.multiplyScalar(away).add(center)
    this.heading = { target: center, away }
    this.zoomGoal = away
    cancelAnimationFrame(this.zoomFrame)
    const start = performance.now()
    const tick = () => {
      const k = Math.min(1, (performance.now() - start) / CENTRE_MS)
      const e = 1 - (1 - k) ** 3
      target.lerpVectors(from.target, center, e)
      this.camera.position.lerpVectors(from.at, to, e)
      this.orbit.update()
      this.draw()
      this.zoomFrame = k < 1 && !this.dead ? requestAnimationFrame(tick) : 0
      if (k === 1) this.heading = null
    }
    tick()
  }
  private heading: { target: T.Vector3; away: number } | null = null

  /** The shortest distance from which these parts are still whole in the view, looking along -way at `center`. */
  private closeTo(parts: Shown[], center: T.Vector3, way: T.Vector3) {
    const side = new T.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0)
    const up = new T.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
    const tall = Math.tan((this.camera.fov / 2) * (Math.PI / 180)) * CLOSE_FILL
    const wide = tall * this.camera.aspect
    const v = new T.Vector3()
    let away = this.orbit.minDistance
    for (const s of parts) {
      const t = this.meshOf(s.item.id)
      for (let i = 0; i < t.length; i += 3) {
        v.fromArray(t, i).applyQuaternion(s.item.q).add(s.item.p).sub(center)
        away = Math.max(away, v.dot(way) + Math.max(Math.abs(v.dot(side)) / wide, Math.abs(v.dot(up)) / tall))
      }
    }
    return away
  }

  /** see setFoot */
  private foot = 0
  private near = false

  private resize = () => {
    const w = this.box.clientWidth
    const h = this.box.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.setLens()
    this.renderer.render(this.scene, this.camera) // at once: setSize blanked the canvas
  }

  /** The picture moves up by half of what a panel covers, so the middle of the view is the middle of the free part. */
  private setLens(foot = this.foot) {
    const w = this.box.clientWidth
    const h = this.box.clientHeight
    if (foot) this.camera.setViewOffset(w, h, 0, foot / 2, w, h)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
  }

  /** Height in px that the guide / motion panel covers at the bottom. */
  setFoot(px: number) {
    const h = this.box.clientHeight
    const foot = Math.min(Math.max(0, Math.round(px)), Math.round(h * 0.6))
    if (foot === this.foot) return
    const first = !this.foot || !foot
    this.foot = foot
    this.setLens()
    // at the bench the camera is on one part, and stays there when the panel goes
    if (this.bench) this.near = true
    if (first && !this.near) this.fit()
    else this.draw()
    if (!foot) this.near = false
  }

  /** Camera back to a view of the whole model. `room` = distance factor. */
  fit(room = this.motion ? (this.motion.field ? 1.55 : 1.3) : 1.1, foot = this.foot) {
    cancelAnimationFrame(this.zoomFrame)
    this.zoomFrame = 0
    this.heading = null
    const box = new T.Box3()
    this.shown.forEach((s) => box.expandByObject(s.obj))
    if (box.isEmpty()) box.set(new T.Vector3(-70, 0, -70), new T.Vector3(70, 20, 70))
    const ball = box.getBoundingSphere(new T.Sphere())
    const free = (this.box.clientHeight - foot) / (this.box.clientHeight || 1)
    const half = Math.atan(Math.tan((this.camera.fov / 2) * (Math.PI / 180)) * Math.min(free, this.camera.aspect))
    const dist = Math.max(60, (ball.radius / Math.sin(half)) * room)
    this.orbit.target.copy(ball.center)
    const from = new T.Vector3(0.6, 0.75, 0.9)
    // driving: from behind, a little to the side
    if (this.motion?.field) {
      const { forward, heading } = this.motion.sim.chassis
      from.copy(forward).negate().applyAxisAngle(new T.Vector3(0, 1, 0), heading + 0.45).setY(0.62)
    }
    this.camera.position.copy(ball.center).add(from.normalize().multiplyScalar(dist))
    this.whole = dist
    this.orbit.update()
    this.draw()
  }

  /** Small JPEG of the whole model from the standard side, for the list of saved models. */
  snapshot(): string | null {
    if (!this.items.length || !this.box.clientWidth) return null
    const eye = this.camera.position.clone()
    const target = this.orbit.target.clone()
    const { whole } = this
    const lit = Array.from(this.selected)
    this.select([], true)
    this.setLens(0)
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
    this.setLens()
    this.select(lit, true)
    this.camera.position.copy(eye)
    this.orbit.target.copy(target)
    this.whole = whole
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
    const hidden = [this.grid, this.dots, this.marker, this.plugs, this.arrows.getHelper(), ...(this.ghost ? [this.ghost.obj] : [])]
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
    const wait = missing.length >= MANY && !this.wait ? { for: 'parts' as const, done: 0 } : null
    if (wait) this.wait = wait
    this.emit()
    try {
      const found = await Promise.all(
        missing.map(async (id) => {
          const part = this.catalog.get(id)
          if (!part) throw new Error(tr('ไม่พบชิ้นส่วน {0} ในคลัง', id))
          const model = await loadPartModel(part)
          if (wait && this.wait === wait) {
            wait.done += 1 / missing.length
            if (!this.dead) this.emit()
          }
          return model
        }),
      )
      found.forEach((m) => this.models.set(m.part.id, m))
    } finally {
      this.loading--
      if (wait && this.wait === wait) this.wait = null
      if (!this.dead) this.emit()
    }
  }

  /** A wheel as a chain or belt sees it. */
  private wheelOf(uid: number): LoopWheel | null {
    const s = this.shown.get(uid)
    const axis = s && wheelAxis(s.item.p, s.joints)
    return axis ? { ...axis, name: this.catalog.get(s!.item.id)?.name ?? '' } : null
  }

  private syncLoop(item: Placed) {
    const old = this.shown.get(item.uid)
    if (LINES[item.id]) {
      const ends = this.endsOf(item)
      if (!ends) return
      const line = (old?.loop as LineShape) ?? new LineShape(LINES[item.id])
      const p = line.fit(ends.a, ends.b, ends.via)
      if (!old) {
        line.obj.userData = { uid: item.uid }
        this.scene.add(line.obj)
      }
      line.obj.position.copy(p)
      line.obj.updateMatrixWorld(true)
      this.shown.set(item.uid, { item: { ...item, p }, obj: line.obj, loop: line, joints: [], radius: line.radius, route: ends.route ?? old?.route })
      return
    }
    const [a, b] = item.on!.map((uid) => this.wheelOf(uid))
    if (!a || !b) return
    const loop = (old?.loop as LoopShape) ?? new LoopShape(LOOPS[item.id])
    const p = loop.fit(a, b)
    if (!old) {
      loop.obj.userData = { uid: item.uid }
      this.scene.add(loop.obj)
    }
    loop.obj.position.copy(p)
    loop.obj.updateMatrixWorld(true)
    this.shown.set(item.uid, { item: { ...item, p }, obj: loop.obj, loop, joints: [], radius: loop.radius })
  }

  private sync() {
    const keep = new Set(this.items.map((i) => i.uid))
    this.shown.forEach((s, uid) => {
      if (keep.has(uid)) return
      this.tint(s.obj, null)
      this.scene.remove(s.obj)
      s.loop?.dispose()
      this.shown.delete(uid)
    })
    for (const item of this.items) {
      if (item.on) continue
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
    this.items.forEach((item) => item.on && this.syncLoop(item))
    this.selected.forEach((uid) => keep.has(uid) || this.selected.delete(uid))
    this.placeArrows()
    this.draw()
  }

  private commit(items: Placed[]) {
    this.past = [...this.past, this.items].slice(-HISTORY)
    this.future = []
    const uids = new Set(items.map((i) => i.uid))
    const whole = items
      .filter((i) => !i.on || i.on.every((uid) => uids.has(uid)))
      .map((i) => (i.via?.some((v) => !uids.has(v.uid)) ? { ...i, via: i.via.filter((v) => uids.has(v.uid)) } : i))
    this.items = whole
    this.revision++
    this.sync()
    // a chain stays only while its two wheels still line up
    const off = whole.filter((i) => {
      if (!i.on || LINES[i.id]) return false
      const [a, b] = i.on.map((uid) => this.wheelOf(uid))
      return !a || !b || !fitLoop(a, b, i.id).ok
    })
    if (off.length) {
      this.items = whole.filter((i) => !off.includes(i))
      this.sync()
      this.onError(tr('ถอดโซ่หรือสายพานออกให้แล้ว เพราะเฟืองสองตัวไม่ตรงกัน'))
    }
    this.emit()
  }

  // ── the bench: one part cut, bent or resized (workshop.ts) ──
  private canShopNow() {
    if (this.selected.size !== 1 || this.busy || this.ghost) return null
    const id = this.shown.get(Array.from(this.selected)[0])?.item.id
    const part = id && this.catalog.get(baseOf(id))
    return part ? shopTools(part, this.models.get(baseOf(id))?.size ?? this.models.get(id)?.size) : null
  }

  async startShop() {
    if (!this.canShopNow()) return
    const uid = Array.from(this.selected)[0]
    const mine = ++this.ticket
    const whole = baseOf(this.shown.get(uid)!.item.id)
    try {
      await this.need([whole])
    } catch (e) {
      this.onError(e instanceof Error ? e.message : tr('โหลดชิ้นส่วนไม่สำเร็จ'))
      return
    }
    const s = this.shown.get(uid)
    if (this.dead || mine !== this.ticket || !s || this.busy) return
    this.bench = new Workshop({
      scene: this.scene, camera: this.camera, box: this.box, draw: this.draw, changed: () => this.bench && this.emit(), tell: this.onError,
      base: this.models.get(whole)!, now: this.models.get(s.item.id)!, item: s.item, obj: s.obj, tint: (o, look) => this.tint(o, look),
      look: (o) => this.lookAt(o), lookFrom: (o, from) => this.lookAt(o, true, from),
      finish: (pieces) => this.finishShop(uid, pieces),
    }, this.alarm, cssColor('--tone-blue'))
    if (this.bench.state().tool !== 'bend') this.lookAt(s.obj, true)
    this.placeArrows()
    this.emit()
    this.draw()
  }

  /** One part fills the view, from where the user was looking. Without `always` only when it is far too big or small on the screen. */
  private lookAt(obj: T.Object3D, always = false, side?: T.Vector3) {
    const ball = new T.Box3().setFromObject(obj).getBoundingSphere(new T.Sphere())
    const half = Math.atan(Math.tan((this.camera.fov / 2) * (Math.PI / 180)) * Math.min(0.6, this.camera.aspect))
    const far = Math.max(90, (ball.radius / Math.sin(half)) * 0.95)
    const now = this.camera.position.distanceTo(this.orbit.target)
    if (!always && now > far * 0.8 && now < far * 4) return
    const from = (side?.clone() ?? this.camera.position.clone().sub(this.orbit.target)).normalize()
    this.orbit.target.copy(ball.center)
    this.camera.position.copy(ball.center).addScaledVector(from, far)
    this.orbit.update()
  }

  /** The part is replaced by what came off the bench. */
  private async finishShop(uid: number, pieces: Piece[]): Promise<T.Object3D[] | null> {
    this.bench = null
    try {
      await this.need(pieces.map((p) => p.id))
    } catch (e) {
      this.onError(e instanceof Error ? e.message : tr('ทำชิ้นนี้ไม่สำเร็จ'))
      this.emit()
      return null
    }
    if (this.dead) return null
    const fresh: Placed[] = pieces.map((p, i) => ({ uid: i ? this.nextUid++ : uid, ...p }))
    // the drawn copy of the old part goes, also when a piece keeps its number
    const old = this.shown.get(uid)
    if (old) {
      this.tint(old.obj, null)
      this.scene.remove(old.obj)
      this.shown.delete(uid)
    }
    this.selected.clear()
    this.commit(this.items.flatMap((i) => (i.uid === uid ? fresh : [i])))
    // the smaller piece is the one to throw away or put somewhere else
    const small = fresh.reduce((a, b) => (this.shown.get(b.uid)!.radius < this.shown.get(a.uid)!.radius ? b : a))
    this.select([small.uid])
    return fresh.map((f) => this.shown.get(f.uid)!.obj)
  }

  stopShop() {
    if (!this.bench || this.bench.state().busy) return
    this.bench.close()
    this.bench = null
    this.placeArrows()
    this.emit()
    this.draw()
  }

  /** Tell the page, but only when something it shows has changed (the pointer moves far more often than that). */
  private emit() {
    if (!this.wiring) this.showBends()
    const g = this.ghost
    const now: BuilderState = {
      count: this.items.length,
      selected: Array.from(this.selected),
      selectedIds: this.items.filter((i) => this.selected.has(i.uid)).map((i) => i.id),
      placing: g && { ids: g.parts.map((p) => p.id), moving: g.moving.length > 0, joined: g.mode, options: g.options, pick: g.options ? ((g.pick % g.options) + g.options) % g.options : 0, lift: Math.round(g.lift), blocked: g.blocked && (this.catalog.get(g.blocked)?.name ?? g.blocked), full: g.full },
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      loading: this.loading > 0 || (!!this.wait && this.wait.for !== 'parts'),
      wait: this.wait,
      zoom: this.zoomNow,
      revision: this.revision,
      guide: this.guide && { at: this.guide.at, total: this.guide.steps.length, parts: this.floating().flat().map((m) => this.shown.get(this.guide!.uids[m.part])!.item.id) },
      motion: this.motion && {
        controls: this.motion.sim.controls.map(({ kind, motors, train, ratio, rpm, stroke, group }, i) => ({ kind, motors, train, ratio, rpm, stroke, group: group.length, stuck: this.motion!.stuck.get(i) ?? 0 })),
        drive: this.motion.sim.driveInfo,
        air: this.motion.air,
      },
      looping: this.looping && { id: this.looping.id, picked: this.looping.first === null ? 0 : 1 },
      wiring: this.wiring && { id: this.wiring.id, from: this.wiring.from && this.plugName(this.wiring.from), via: this.wiring.via.length },
      line: this.lineOfSelected(),
      canLoop: this.loopOfSelected(),
      canShop: this.canShopNow(),
      shop: this.bench?.state() ?? null,
    }
    const text = JSON.stringify(now)
    if (text === this.told) return
    this.told = text
    this.onState(now)
  }

  data(): BuildData {
    const n = (v: number) => Math.round(v * 1e5) / 1e5
    const place = new Map(this.items.map((i, k) => [i.uid, k]))
    return {
      v: 1,
      parts: this.items.map(({ id, p, q, on, at, via }) => ({
        id, p: [n(p.x), n(p.y), n(p.z)], q: [n(q.x), n(q.y), n(q.z), n(q.w)],
        ...(on && { on: [place.get(on[0])!, place.get(on[1])!] as [number, number] }),
        ...(at && { at }),
        ...(via?.length && { via: via.map((v) => [place.get(v.uid)!, n(v.p.x), n(v.p.y), n(v.p.z)] as [number, number, number, number]) }),
      })),
    }
  }

  /** Replace the whole model (open, new). Not undoable. False = it could not be loaded, the old model stays. */
  async open(data: BuildData): Promise<boolean> {
    const mine = ++this.ticket
    try {
      await this.need(data.parts.filter((p) => !p.on).map((p) => p.id))
    } catch (e) {
      this.onError(e instanceof Error ? e.message : tr('เปิดโมเดลไม่สำเร็จ'))
      return false
    }
    if (this.dead || mine !== this.ticket) return false
    this.stopShop()
    this.stopGuide()
    this.stopMotion()
    this.looping = null
    this.known = null
    this.stopWiring()
    this.dropGhost()
    this.selected.clear()
    const first = this.nextUid
    this.nextUid += data.parts.length
    this.items = data.parts.map((p, i) => ({
      uid: first + i, id: p.id, p: new T.Vector3(...p.p), q: new T.Quaternion(...p.q).normalize(),
      ...(p.on && { on: [first + p.on[0], first + p.on[1]] as [number, number] }),
      ...(p.at && { at: p.at }),
      ...(p.via && { via: p.via.map(([k, x, y, z]) => ({ uid: first + k, p: new T.Vector3(x, y, z) })) }),
    }))
    this.past = []
    this.future = []
    this.sync()
    this.fit()
    this.emit()
    return true
  }

  /** Add ready-placed parts beside the model (they stand on the floor around the middle). One part alone goes in the hand. */
  async insert(parts: PlacedPart[]) {
    if (this.busy || !parts.length) return
    if (parts.length === 1) return this.take(parts[0].id)
    this.cancel()
    const mine = this.ticket
    try {
      await this.need(parts.map((p) => p.id))
    } catch (e) {
      this.onError(e instanceof Error ? e.message : tr('โหลดชิ้นส่วนไม่สำเร็จ'))
      return
    }
    if (this.dead || mine !== this.ticket) return
    const there = new T.Box3()
    this.shown.forEach((s) => there.expandByObject(s.obj))
    const fresh = parts.map((p) => ({ uid: this.nextUid++, id: p.id, p: new T.Vector3(...p.p), q: new T.Quaternion(...p.q).normalize() }))
    if (!there.isEmpty()) {
      const low = Math.min(...fresh.map((i) => i.p.x - Math.hypot(...this.models.get(i.id)!.size) / 2))
      const by = Math.ceil((there.max.x + CELL * 2 - low) / FLOOR_STEP) * FLOOR_STEP
      fresh.forEach((i) => { i.p.x += by })
    }
    this.commit([...this.items, ...fresh])
    this.select(fresh.map((i) => i.uid))
    this.fit()
  }

  undo() {
    if (this.busy) return
    this.cancel()
    const last = this.past.pop()
    if (!last) return
    this.future.push(this.items)
    this.restore(last)
  }

  redo() {
    if (this.busy) return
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

  /** A mode that only shows the model: nothing can be changed. */
  private get busy() {
    return !!this.guide || !!this.motion || !!this.bench || (!!this.wait && this.wait.for !== 'parts')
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
    if (this.busy) return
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
    const solid = Array.from(this.selected).some((uid) => !this.shown.get(uid)?.loop) // a cable or chain goes where its ends are
    if (!solid || this.ghost || this.busy || this.locked) {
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
        if (s.loop || !other || SOFT.test(other.name)) continue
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
    this.onError(tr('วางตรงนี้ไม่ได้ ทับกับ {0}', this.catalog.get(id)?.name ?? tr('ชิ้นอื่น')))
  }

  /** The parts in hand if they were dropped at p, q. */
  private dropped(p: T.Vector3, q: T.Quaternion) {
    return this.ghost!.parts.map((part) => ({ id: part.id, p: part.p.clone().applyQuaternion(q).add(p), q: q.clone().multiply(part.q).normalize() }))
  }

  private stepOf(id: string) {
    return SLIDE_STEP[familyOf(this.catalog.get(id)?.s ?? 'iq')]
  }

  remove() {
    if (this.busy) return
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
    if (this.busy) return
    if (LOOPS[id]) return this.startLoop(id)
    if (LINES[id]) return this.startLine(id)
    this.stopWiring()
    this.looping = null
    const mine = ++this.ticket
    try {
      await this.need([id])
    } catch (e) {
      this.onError(e instanceof Error ? e.message : tr('โหลดชิ้นส่วนไม่สำเร็จ'))
      return
    }
    if (this.dead || mine !== this.ticket) return
    const base = restingQuat(this.models.get(id)!.size)
    this.hold([{ id, p: new T.Vector3(), q: new T.Quaternion() }], base, [])
  }

  /** Pick the selected parts up (move), or carry a copy of them. */
  carry(copy: boolean) {
    if (this.busy) return
    const picked = this.items.filter((i) => this.selected.has(i.uid) && !i.on)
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
    this.withLoops(moving).forEach((uid) => {
      const s = this.shown.get(uid)
      if (s) s.obj.visible = false
    })
    const start = moving.length ? this.shown.get(moving[0])!.item.p.clone() : this.orbit.target.clone()
    this.ghost = {
      parts, joints: free.length ? free : all, corners, obj, base, roll: 0, slide: 0, pick: 0,
      target: null, floor: start.setY(0), lift, moving, mode: null, options: 0, blocked: null, full: false, checked: '', order: null,
    }
    if (this.pointer) this.aim(this.pointer.x, this.pointer.y)
    else this.place()
  }

  private dropGhost() {
    const g = this.ghost
    if (!g) return
    this.tint(g.obj, null)
    this.scene.remove(g.obj)
    this.withLoops(g.moving).forEach((uid) => {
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
    if (this.wiring) {
      this.stopWiring()
      this.emit()
    }
    if (this.looping) {
      this.looping = null
      this.select([])
      this.emit()
    }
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

  /** Turn as seen on the screen: 1 = clockwise, -1 = the other way. */
  spin(way: 1 | -1, deg: number) {
    if (this.busy) return
    if (!this.ghost && this.selected.size) this.carryInPlace()
    const g = this.ghost
    if (!g) return
    // what only fits in certain ways goes to the next one at every press
    const by = way * (g.mode === 'dock' ? 90 : deg)
    const was = g.obj.quaternion.clone().invert()
    this.turn(-by)
    // a joint can point either way: look at what it did, and go the other way when that was wrong
    const { x, y, z, w } = g.obj.quaternion.clone().multiply(was)
    const seen = new T.Vector3(x, y, z).multiplyScalar(Math.sign(w) || 1).dot(this.camera.position.clone().sub(g.obj.position))
    if (seen * way > 1e-6) this.turn(2 * by)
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
    if (this.busy || this.drag) return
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

  /** A nut holds the screw from one side only (lock nuts); what comes next on the screw rests on its back. Empty for every other part. */
  private backOf(s: Shown, peg: Joint): Joint[] {
    if (peg.k !== 2) return []
    const on = s.joints.filter((j) => j.k !== 2 && isJoined(j, peg))
    if (!on.length || on.some((j) => j.n.dot(peg.n) > 0.999)) return []
    const t = this.meshOf(s.item.id)
    const v = new T.Vector3()
    let top = -Infinity
    for (let i = 0; i < t.length; i += 3) {
      v.fromArray(t, i).applyQuaternion(s.item.q).add(s.item.p).sub(peg.p)
      const along = v.dot(peg.n)
      if (v.lengthSq() - along * along < NUT_R * NUT_R) top = Math.max(top, along)
    }
    return top > 0 ? [{ ...on[0], p: peg.p.clone().addScaledVector(peg.n, Math.min(top, peg.l)), n: peg.n.clone(), o: 0 }] : []
  }

  /** Where the ghost goes, from its target or the floor. */
  private place() {
    const g = this.ghost
    if (!g) return
    let p: T.Vector3 | null = null
    let q = g.base
    g.mode = null
    g.options = 0
    let full = false
    if (g.target) {
      const list = this.jointsFor(g.target)
      g.options = list.length
      const joint = list[((g.pick % list.length) + list.length) % list.length]
      const pose = joint && solveJoin({ target: g.target.joint, ghost: joint, base: g.base, roll: g.roll, slide: g.slide, at: g.target.at, near: g.target.near })
      if (pose) {
        p = pose.p
        q = pose.q
        g.mode = pose.mode
        const peg = g.target.joint
        full = peg.k === 2 && peg.f === 'v5' && moveJoint(joint, p, q).p.sub(peg.p).dot(peg.n) > peg.l - MIN_THREAD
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
    if (spot !== g.checked || full !== g.full) {
      g.checked = spot
      const was = g.blocked || g.full
      g.full = full
      g.blocked = this.wall(this.dropped(p, q), new Set(g.moving), performance.now() + CHECK_MS)
      const no = g.blocked || g.full
      if (!was !== !no) this.tint(g.obj, no ? 'blocked' : 'ghost')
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
    if (g.full) return this.onError(tr('สกรูตัวนี้ไม่เหลือเกลียวให้ต่อแล้ว ใช้สกรูที่ยาวกว่านี้'))
    const root = g.obj
    const placed = this.dropped(root.position, root.quaternion).map((part, i) => ({ uid: g.moving[i] ?? this.nextUid++, ...part }))
    const same = (a: Placed, b: Placed) => a.id === b.id && a.p.distanceTo(b.p) < 0.2 && Math.abs(a.q.dot(b.q)) > 0.9999
    if (!g.moving.length && placed.every((n) => this.items.some((i) => same(i, n)))) {
      this.onError(tr('มีชิ้นนี้อยู่ตรงนี้แล้ว'))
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

  // ── chains and belts ──
  /** These parts and the chains that hang on them. */
  private withLoops(uids: number[]) {
    return [...uids, ...this.items.filter((i) => i.on?.some((uid) => uids.includes(uid))).map((i) => i.uid)]
  }

  private loopOfSelected(): string | null {
    if (this.selected.size !== 2 || this.busy) return null
    const [a, b] = Array.from(this.selected, (uid) => this.wheelOf(uid))
    if (!a || !b) return null
    const kind = Object.entries(LOOPS).find(([, l]) => l.fits.test(a.name) && l.fits.test(b.name))
    return kind ? kind[0] : null
  }

  /** Put a chain or belt on: over the two selected wheels, else the next two that are tapped. */
  startLoop(id: string) {
    if (this.busy) return
    const two = this.loopOfSelected() ? Array.from(this.selected) : null
    this.cancel()
    if (two) return this.putLoop(two[0], two[1], id)
    this.looping = { id, first: null }
    this.select([])
    this.emit()
  }

  private putLoop(a: number, b: number, id?: string) {
    const [x, y] = [this.wheelOf(a), this.wheelOf(b)]
    const fit: LoopFit = x && y ? fitLoop(x, y, id) : { ok: false, why: tr('สองชิ้นนี้คล้องโซ่ไม่ได้') }
    this.looping = null
    if (fit.ok === false) {
      this.onError(fit.why)
      return this.emit()
    }
    if (this.items.some((i) => i.on?.includes(a) && i.on.includes(b))) {
      this.onError(tr('สองตัวนี้คล้องกันอยู่แล้ว'))
      return this.emit()
    }
    const uid = this.nextUid++
    this.commit([...this.items, { uid, id: fit.id, p: x!.p.clone().lerp(y!.p, 0.5), q: new T.Quaternion(), on: [a, b] }])
    this.select([uid])
  }

  private pickWheel(uid: number) {
    const l = this.looping!
    const wheel = this.wheelOf(uid)
    const { kind, fits } = LOOPS[l.id]
    // the first wheel decides: a 9P sprocket gets the 9P chain, whichever chain was picked
    const id = wheel && (fits.test(wheel.name) ? l.id : l.first === null || l.first === uid ? Object.keys(LOOPS).find((k) => LOOPS[k].kind === kind && LOOPS[k].fits.test(wheel.name)) : null)
    if (!id) return this.onError(kind === 'chain' ? tr('ชิ้นนี้ไม่ใช่เฟืองโซ่ของโซ่เส้นนี้') : tr('ชิ้นนี้ไม่ใช่รอกของสายพานเส้นนี้'))
    l.id = id
    if (l.first === null || l.first === uid) {
      l.first = uid
      this.select([uid])
      return this.emit()
    }
    this.putLoop(l.first, uid, l.id)
  }

  // ── cables and air tubes ──
  private plugEnd(uid: number, plug: number): LineEnd | null {
    const s = this.shown.get(uid)
    const found = s && plugsOf(s.item.id)[plug]
    return found ? plugAt(found, s!.obj.position, s!.obj.quaternion) : null // where it is drawn: motion mode moves it
  }

  private endsOf(item: Placed) {
    const [a, b] = item.on!.map((uid, i) => this.plugEnd(uid, item.at?.[i] ?? 0))
    if (!a || !b) return null
    const via = (item.via ?? []).flatMap((v) => {
      const s = this.shown.get(v.uid)
      return s ? [v.p.clone().applyQuaternion(s.obj.quaternion).add(s.obj.position)] : []
    })
    const around = (k: 0 | 1, target: T.Vector3) => {
      const s = this.shown.get(item.on![k])!
      const half = this.models.get(s.item.id)!.size.map((v) => v / 2) as [number, number, number]
      return aroundOwn(plugsOf(s.item.id)[item.at?.[k] ?? 0], half, s.obj.position, s.obj.quaternion, target)
    }
    // motion and guide: the way found at rest, its points go along with the parts they lie at
    const old = this.shown.get(item.uid)
    if (this.busy) return { a, b, via: (old?.route?.points ?? []).map((v) => this.fromPart(v)) }
    const key = JSON.stringify([a, b, via])
    const among = this.solids()
    if (old?.route && old.route.key === key && !this.nearRoute(old.route, among)) {
      const route = { ...old.route, among }
      return { a, b, via: route.points.map((v) => this.fromPart(v)), route }
    }
    const space = this.spaceNow()
    const spec = LINES[item.id]
    const r = spec.thick / 2
    const stub = stubOf(spec)
    let best = [...around(0, via[0] ?? b.p), ...via, ...around(1, via[via.length - 1] ?? a.p).reverse()]
    const bad = (way: T.Vector3[]) => {
      const { curve, length } = linePath(a, b, way, spec.head[2] * 0.6)
      return space.pierced(curve.getSpacedPoints(Math.max(12, Math.ceil(length / 4))), r, stub)
    }
    let least = bad(best)
    if (least) {
      const stops = [a.p.clone().addScaledVector(a.n, stub), ...via, b.p.clone().addScaledVector(b.n, stub)]
      const legs = stops.slice(1).map((to, i) => space.find(stops[i], to, r))
      const join = (parts: T.Vector3[][]) => parts.flatMap((leg, i) => leg.slice(1, i === parts.length - 1 ? -1 : undefined))
      for (const way of [join(legs), join(legs.map((leg) => hugCorners(leg, 14))), join(legs.map((leg) => hugCorners(leg, 6)))]) {
        const now = bad(way)
        if (now < least) [best, least] = [way, now]
        if (!least) break
      }
    }
    const nearer = (p: T.Vector3) => item.on![p.distanceTo(a.p) <= p.distanceTo(b.p) ? 0 : 1]
    const path = linePath(a, b, best, spec.head[2] * 0.6).curve.getSpacedPoints(60)
    const route: Route = { among, key, path, points: best.map((p) => this.toPart(space.near(p) ?? nearer(p), p)) }
    return { a, b, via: best, route }
  }

  private toPart(uid: number, p: T.Vector3) {
    const { obj } = this.shown.get(uid)!
    return { uid, p: p.clone().sub(obj.position).applyQuaternion(obj.quaternion.clone().invert()) }
  }

  private fromPart({ uid, p }: { uid: number; p: T.Vector3 }) {
    const { obj } = this.shown.get(uid)!
    return p.clone().applyQuaternion(obj.quaternion).add(obj.position)
  }

  private solidList: { items: Placed[]; known: number; solid: Placed[] } | null = null
  /** Everything that is not a line or chain; the same array as long as the model is the same. */
  private solids(): Placed[] {
    const { items, shown } = this
    if (this.solidList?.items !== items || this.solidList.known !== shown.size) this.solidList = { items, known: shown.size, solid: this.items.filter((i) => !i.on && this.shown.has(i.uid)) }
    return this.solidList.solid
  }

  private changes: { from: Placed[]; to: Placed[]; list: Placed[] } | null = null
  /** Has a part come, gone or moved close to this line? (a part far off must not cost a new search of every cable) */
  private nearRoute(route: Route, now: Placed[]): boolean {
    if (route.among === now) return false
    if (this.changes?.from !== route.among || this.changes.to !== now) {
      const [before, after] = [new Set(route.among), new Set(now)]
      this.changes = { from: route.among, to: now, list: [...route.among.filter((i) => !after.has(i)), ...now.filter((i) => !before.has(i))] }
    }
    return this.changes.list.some((i) => {
      const size = this.models.get(i.id)?.size
      const reach = (size ? Math.hypot(...size) / 2 : 0) + 25
      return route.path.some((v) => v.distanceTo(i.p) < reach)
    })
  }

  /** The parts around the lines: those with a plug in use and all that stand close to them. A part lying far off would only stretch the search grid. */
  private aroundLines(): Placed[] {
    const plugged = new Set(this.items.flatMap((i) => (LINES[i.id] ? [...i.on!, ...(i.via ?? []).map((v) => v.uid)] : [])))
    const box = new T.Box3()
    const grow = (i: Placed) => {
      const r = this.shown.get(i.uid)!.radius
      box.expandByPoint(i.p.clone().addScalar(r)).expandByPoint(i.p.clone().addScalar(-r))
    }
    let rest = this.solids().filter((i) => !plugged.has(i.uid) || void grow(i))
    for (let before = -1; before !== rest.length; ) {
      before = rest.length
      const room = box.clone().expandByScalar(60)
      rest = rest.filter((i) => room.distanceToPoint(i.p) > this.shown.get(i.uid)!.radius || void grow(i))
    }
    const out = new Set(rest)
    return this.solids().filter((i) => !out.has(i))
  }

  /** The parts as obstacles for lines, made again only when one has changed. */
  private spaceNow(): Space {
    const solid = this.aroundLines()
    if (this.space && this.space.items.length === solid.length && solid.every((i, k) => i === this.space!.items[k])) return this.space.space
    const space = new Space(solid.map((i) => {
      const tris = this.meshOf(i.id)
      let cloud = this.clouds.get(i.id)
      if (!cloud) this.clouds.set(i.id, (cloud = cloudOf(tris)))
      return { uid: i.uid, p: i.p, q: i.q, tris, cloud, radius: this.shown.get(i.uid)!.radius * 1.5 }
    }))
    this.space = { items: solid, space }
    return space
  }

  /** "Robot Brain พอร์ต 3" */
  private plugName({ uid, plug }: { uid: number; plug: number }) {
    const id = this.shown.get(uid)?.item.id ?? ''
    const all = plugsOf(id)
    return `${this.catalog.get(id)?.name ?? tr('ชิ้นส่วน')}${all.length > 1 && all[plug] ? ` ${all[plug].label}` : ''}`
  }

  /** Plugs of the whole model that this line fits and nothing is in. */
  private freePlugs(line: string) {
    const used = new Set(this.items.flatMap((i) => (i.at && LINES[i.id] ? i.on!.map((uid, k) => `${uid}:${i.at![k]}`) : [])))
    return this.items.flatMap((i) => (i.on ? [] : plugsFor(line, i.id).filter((x) => !used.has(`${i.uid}:${x.index}`)).map((x) => ({ uid: i.uid, id: i.id, plug: x.index, spec: x.plug }))))
  }

  startLine(id: string) {
    if (this.busy) return
    this.cancel()
    this.select([])
    this.wiring = { id, from: null, via: [] }
    this.showPlugs()
    this.emit()
  }

  private stopWiring() {
    if (!this.wiring) return
    this.wiring = null
    this.plugs.visible = this.dots.visible = this.marker.visible = false
    this.draw()
  }

  /** Take back the last point, then the first plug. */
  backLine() {
    const w = this.wiring
    if (!w) return
    if (w.via.length) w.via.pop()
    else w.from = null
    this.showPlugs()
    this.emit()
  }

  private showPlugs() {
    const w = this.wiring!
    const start = w.from
    const from = start && { id: this.shown.get(start.uid)!.item.id, uid: start.uid, plug: plugsOf(this.shown.get(start.uid)!.item.id)[start.plug] }
    const spots = this.freePlugs(w.id).filter((x) => !from || !cannotJoin(w.id, from, { id: x.id, uid: x.uid, plug: x.spec })).map((x) => this.plugEnd(x.uid, x.plug)!.p)
    this.setPoints(this.plugs, spots)
    this.setPoints(this.dots, w.via.map((v) => v.p.clone().applyQuaternion(this.shown.get(v.uid)!.item.q).add(this.shown.get(v.uid)!.item.p)))
    const at = start && this.plugEnd(start.uid, start.plug)
    this.marker.visible = !!at
    if (at) {
      this.marker.position.copy(at.p)
      this.marker.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), at.n)
    }
    this.draw()
  }

  private setPoints(points: T.Points, spots: T.Vector3[]) {
    points.geometry.dispose()
    points.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(spots.flatMap((p) => p.toArray()), 3))
    points.visible = spots.length > 0
  }

  /** A tap while a line is laid: a plug, the part that has one, or a surface to lead it over. */
  private pickPlug(x: number, y: number, hit: { uid: number; point: T.Vector3; normal: T.Vector3 } | null) {
    const w = this.wiring!
    const r = this.renderer.domElement.getBoundingClientRect()
    const free = this.freePlugs(w.id).map((plug) => {
      const at = this.plugEnd(plug.uid, plug.plug)!.p.project(this.camera)
      return { ...plug, px: Math.hypot(((at.x + 1) / 2) * r.width + r.left - x, ((1 - at.y) / 2) * r.height + r.top - y) }
    }).sort((a, b) => a.px - b.px)
    // the part itself was tapped: its nearest plug, however far
    const own = hit && hit.uid !== w.from?.uid ? free.find((f) => f.uid === hit.uid) : undefined
    const plug = own ?? free.find((f) => f.px < PLUG_PX && f.uid !== w.from?.uid)
    if (!plug) {
      if (!hit) return
      if (!w.from) return this.onError(noPlug(w.id, this.catalog.get(this.shown.get(hit.uid)!.item.id)?.name ?? ''))
      if (w.via.length >= MAX_VIA) return this.onError(tr('พาดสายผ่านได้ไม่เกิน {0} จุด', MAX_VIA))
      const s = this.shown.get(hit.uid)!
      if (s.loop) return
      const over = hit.point.clone().addScaledVector(hit.normal, LINES[w.id].thick / 2 + 0.4)
      w.via.push({ uid: hit.uid, p: over.sub(s.item.p).applyQuaternion(s.item.q.clone().invert()) })
      this.showPlugs()
      return this.emit()
    }
    if (!w.from) {
      w.from = { uid: plug.uid, plug: plug.plug }
      this.showPlugs()
      return this.emit()
    }
    const start = w.from
    const first = { id: this.shown.get(start.uid)!.item.id, uid: start.uid, plug: plugsOf(this.shown.get(start.uid)!.item.id)[start.plug] }
    const why = cannotJoin(w.id, first, { id: plug.id, uid: plug.uid, plug: plug.spec })
    if (why) return this.onError(why)
    // the hub end first, so its port can be changed later
    const turned = !first.plug.hub && !!plug.spec.hub
    const ends = [start, { uid: plug.uid, plug: plug.plug }]
    if (turned) ends.reverse()
    const uid = this.nextUid++
    this.stopWiring()
    this.commit([...this.items, {
      uid, id: w.id, p: new T.Vector3(), q: new T.Quaternion(), on: [ends[0].uid, ends[1].uid], at: [ends[0].plug, ends[1].plug],
      ...(w.via.length && { via: turned ? [...w.via].reverse() : w.via }),
    }])
    this.select([uid])
  }

  private lineOfSelected(): LineInfo | null {
    if (this.selected.size !== 1 || this.busy) return null
    const item = this.items.find((i) => this.selected.has(i.uid))
    const shape = item && this.shown.get(item.uid)?.loop
    if (!item?.at || !(shape instanceof LineShape)) return null
    const hub = plugsOf(this.shown.get(item.on![0])!.item.id)
    const now = { index: item.at[0], label: hub[item.at[0]]?.label ?? '' }
    const ports = hub[item.at[0]]?.hub ? [now, ...this.freePlugs(item.id).filter((x) => x.uid === item.on![0]).map((x) => ({ index: x.plug, label: x.spec.label }))].sort((a, b) => a.index - b.index) : []
    return { id: item.id, from: this.plugName({ uid: item.on![0], plug: item.at[0] }), to: this.plugName({ uid: item.on![1], plug: item.at[1] }), ...stockLength(item.id, shape.length), ports: ports.length > 1 ? ports : [], port: now.index, bends: item.via?.length ?? 0 }
  }

  /** Move the brain end of the selected cable to another port. */
  setPort(port: number) {
    const uid = Array.from(this.selected)[0]
    if (!this.lineOfSelected()?.ports.some((p) => p.index === port)) return
    this.commit(this.items.map((i) => (i.uid === uid ? { ...i, at: [port, i.at![1]] as [number, number] } : i)))
    this.emit()
  }

  // ── bends of a laid line: drag it anywhere, tap a bend to take it out ──
  private bendsOf(item: Placed) {
    return (item.via ?? []).map((v) => {
      const s = this.shown.get(v.uid)!
      return v.p.clone().applyQuaternion(s.obj.quaternion).add(s.obj.position)
    })
  }

  private selectedLine(): Placed | null {
    if (this.selected.size !== 1 || this.busy || this.ghost || this.looping) return null
    const item = this.items.find((i) => this.selected.has(i.uid))
    return item?.at && LINES[item.id] ? item : null
  }

  private showBends() {
    const item = this.bend?.item ?? this.selectedLine()
    const spots = item ? this.bendsOf(item) : []
    if (!spots.length && !this.plugs.visible) return
    this.setPoints(this.plugs, spots)
    this.draw()
  }

  private toScreen(p: T.Vector3) {
    const r = this.renderer.domElement.getBoundingClientRect()
    const at = p.clone().project(this.camera)
    return { x: ((at.x + 1) / 2) * r.width + r.left, y: ((1 - at.y) / 2) * r.height + r.top }
  }

  /** The bend or the piece of line under the pointer. */
  private bendAt(x: number, y: number, finger: boolean): Bend | null {
    const px = (p: T.Vector3) => { const s = this.toScreen(p); return Math.hypot(s.x - x, s.y - y) }
    let item = this.selectedLine()
    const reach = finger ? 24 : 12
    if (item) {
      const near = this.bendsOf(item).map((p, index) => ({ p, index, px: px(p) })).sort((a, b) => a.px - b.px)[0]
      if (near && near.px < reach) return { item, was: item, index: near.index, fresh: false, at: near.p, from: { x, y }, moved: false }
    }
    // a mouse may take any line at once; a finger turns the view unless the line is selected
    let way = item ? (this.shown.get(item.uid)!.loop as LineShape).points() : []
    let k = way.reduce((best, p, i) => (px(p) < px(way[best]) ? i : best), 0)
    if (!item || px(way[k]) > reach) {
      if (finger) return null
      this.cast(x, y)
      const hit = this.hit()
      item = (hit && this.items.find((i) => i.uid === hit.uid && i.at && LINES[i.id])) || null
      if (!item) return null
      way = (this.shown.get(item.uid)!.loop as LineShape).points()
      k = way.reduce((best, p, i) => (p.distanceToSquared(hit!.point) < way[best].distanceToSquared(hit!.point) ? i : best), 0)
    }
    // the bends before this spot keep their place in the row
    const index = this.bendsOf(item).filter((b) => way.reduce((best, p, i) => (p.distanceToSquared(b) < way[best].distanceToSquared(b) ? i : best), 0) < k).length
    return { item, was: item, index, fresh: true, at: way[k], from: { x, y }, moved: false }
  }

  /** A cable is thinner than a finger: the one next to the tap, unless something is in front of it. */
  private lineNear(x: number, y: number, hit: { distance: number } | null): number | null {
    let best: { uid: number; px: number } | null = null
    this.shown.forEach((s, uid) => {
      if (!(s.loop instanceof LineShape)) return
      for (const p of s.loop.points()) {
        const at = this.toScreen(p)
        const px = Math.hypot(at.x - x, at.y - y)
        if (px < (best?.px ?? 14) && (!hit || p.distanceTo(this.camera.position) < hit.distance + 5)) best = { uid, px }
      }
    })
    return (best as { uid: number } | null)?.uid ?? null
  }

  /** One finger or the left button slides the view instead of turning it. */
  setHand(on: boolean) {
    this.hand = on
    this.orbit.mouseButtons.LEFT = on ? T.MOUSE.PAN : T.MOUSE.ROTATE
    this.orbit.touches = on ? { ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_ROTATE } : { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN }
  }

  private onGrab = (e: PointerEvent) => {
    if (this.bench && !this.hand && !this.touches && e.button === 0) {
      this.cast(e.clientX, e.clientY)
      if (!this.bench.point(this.ray, this.mouse, true)) return
      this.lining = true
      this.orbit.enabled = false
      this.renderer.domElement.setPointerCapture(e.pointerId)
      return
    }
    if (this.hand || this.touches || e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey || this.busy || this.locked || this.ghost || this.looping || this.wiring) return
    this.bend = this.bendAt(e.clientX, e.clientY, e.pointerType !== 'mouse')
    if (!this.bend) return
    this.orbit.enabled = false
    this.renderer.domElement.setPointerCapture(e.pointerId)
  }

  /** Lead the line to the pointer: level with where it was, or over the part that is in front of that. */
  private bendTo(x: number, y: number) {
    const b = this.bend
    if (!b) return
    if (!b.moved) {
      if (Math.hypot(x - b.from.x, y - b.from.y) <= 6) return
      if (b.fresh && (b.was.via?.length ?? 0) >= MAX_VIA) {
        this.dropBend(false)
        return this.onError(tr('สายงอได้ไม่เกิน {0} จุด ลากจุดที่มีอยู่แทน', MAX_VIA))
      }
      b.moved = true
      this.select([b.item.uid], true)
    }
    this.cast(x, y)
    const { ray } = this.ray
    const thick = LINES[b.item.id].thick / 2 + 0.4
    const flat = new T.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new T.Vector3()), b.at)
    const spot = ray.intersectPlane(flat, new T.Vector3())
    if (!spot) return
    const hit = this.hit(true)
    let uid = b.fresh ? null : b.was.via![b.index].uid
    if (hit && hit.distance < spot.distanceTo(ray.origin) + thick) {
      spot.copy(hit.point).addScaledVector(hit.normal, thick)
      uid = hit.uid
    }
    spot.y = Math.max(thick, spot.y)
    // in the air: it goes along with the nearer of the two parts the line is plugged into
    uid ??= b.item.on!.map((on, i) => ({ on, d: this.plugEnd(on, b.item.at![i])!.p.distanceTo(spot) })).sort((p, q) => p.d - q.d)[0].on
    const host = this.shown.get(uid)!.item
    const bend = { uid, p: spot.sub(host.p).applyQuaternion(host.q.clone().invert()) }
    const via = [...(b.was.via ?? [])]
    via.splice(b.index, b.fresh ? 0 : 1, bend)
    b.item = { ...b.was, via }
    this.syncLoop(b.item)
    this.emit()
    this.draw()
  }

  /** The pointer let go. Returns true when that was a drag or took a bend out. */
  private dropBend(keep: boolean): boolean {
    const b = this.bend
    if (!b) return false
    this.bend = null
    this.orbit.enabled = true
    if (b.moved && keep) {
      this.commit(this.items.map((i) => (i.uid === b.item.uid ? b.item : i)))
      return true
    }
    if (b.moved) {
      this.syncLoop(b.was)
      this.emit()
      this.draw()
      return true
    }
    if (!keep || b.fresh) return false // a plain tap: select it as usual
    this.setBends(b.was, b.was.via!.filter((_, i) => i !== b.index))
    return true
  }

  private setBends(item: Placed, via: NonNullable<Placed['via']>) {
    this.commit(this.items.map((i) => (i.uid === item.uid ? { ...item, via: via.length ? via : undefined } : i)))
  }

  /** Take every bend out of the selected line. */
  straighten() {
    const item = this.selectedLine()
    if (item?.via) this.setBends(item, [])
  }

  /** Every cable and tube with the length it needs, for the parts list. */
  lineLengths() {
    return this.items.flatMap((i) => {
      const shape = this.shown.get(i.uid)?.loop
      return i.at && shape instanceof LineShape ? [{ id: i.id, from: this.plugName({ uid: i.on![0], plug: i.at[0] }), to: this.plugName({ uid: i.on![1], plug: i.at[1] }), ...stockLength(i.id, shape.length) }] : []
    })
  }

  /** Air of every cylinder in the model. */
  private airNow() {
    const end = (i: Placed, k: 0 | 1) => ({ uid: i.on![k], id: this.shown.get(i.on![k])!.item.id, p: this.plugEnd(i.on![k], i.at![k])!.p })
    return checkAir(
      this.items.filter((i) => !i.on).map((i) => ({ uid: i.uid, id: i.id, joints: this.shown.get(i.uid)!.joints })),
      this.items.filter((i) => LINES[i.id] && i.at).map((i) => ({ kind: LINES[i.id].kind, a: end(i, 0), b: end(i, 1) })),
    )
  }

  // ── motion: motors move the drawn model ──
  /** The model as the motion solver wants it. */
  private motionSim() {
    const solid = this.items.filter((i) => !i.on)
    const loops = this.items.filter((i) => i.on && LOOPS[i.id]) // an imported chain comes as loose links
    const place = new Map(solid.map((i, k) => [i.uid, k]))
    const parts: StatsPart[] = solid.map((i) => {
      const part = this.catalog.get(i.id)!
      return { id: i.id, name: part.name, c: part.c, p: i.p, q: i.q, joints: this.shown.get(i.uid)!.joints, size: this.models.get(i.id)!.size, tris: this.meshOf(i.id), soft: SOFT.test(part.name), mat: part.mat }
    })
    // a cylinder is two parts here: what it is fixed by, and its rod
    const air = this.airNow()
    const pistons = air.map((a): MotionPiston => {
      const body = place.get(a.uid)!
      const { id, p, q } = solid[body]
      const { stroke, shoulder } = CYLINDERS[id]
      const rod = { ...parts[body], name: 'Cylinder Rod', joints: parts[body].joints.filter((j) => j.k === 2), tris: this.meshOf(id, true) }
      parts[body] = { ...parts[body], joints: parts[body].joints.filter((j) => j.k !== 2), tris: this.meshOf(id, false) }
      return { body, rod: parts.push(rod) - 1, stroke, valve: a.valve, p: new T.Vector3(shoulder, 0, 0).applyQuaternion(q).add(p), n: new T.Vector3(-1, 0, 0).applyQuaternion(q) }
    })
    const sim = new MotionSim(parts, loops.map((i) => ({ id: i.id, a: place.get(i.on![0])!, b: place.get(i.on![1])! })), pistons)
    return { sim, parts, solid, loops, air, pistons }
  }

  /** What the robot can do; `warnings[].parts` are uids here. Worked out once per change. */
  stats(): RobotStats | null {
    if (this.known?.at === this.revision) return this.known.stats
    let stats: RobotStats | null = null
    if (this.items.length > 1 && !this.busy) {
      const { sim, parts, solid } = this.motionSim()
      stats = robotStats(parts, sim)
      stats.warnings.forEach((w) => { w.parts = w.parts.map((i) => solid[i].uid) })
    }
    this.known = { at: this.revision, stats }
    return stats
  }

  /** This robot for the race (lib/vex/game): what it can do and a light copy of it, without details smaller than `cell` m. null = it cannot drive yet. */
  async racer(cell = 0.0015): Promise<RaceRobot | null> {
    this.cancel()
    this.select([])
    await painted()
    if (this.dead || this.loading) return null
    const stats = this.stats()
    const racer = stats && racerOf(stats)
    if (!racer) return null
    const { sim, solid } = this.motionSim()
    const facts = sim.wheelFacts()
    const drawn = (i: number) => this.shown.get(solid[i].uid)!.obj
    const taken = new Set<number>()
    const wheels = facts.flatMap((w) => {
      if (taken.has(w.part)) return [] // two wheels on one shaft
      const same = solid.flatMap((_, i) => (sim.together(w.part, i) ? [i] : []))
      if (same.length > solid.length / 2) return [] // fixed to the chassis
      same.forEach((i) => taken.add(i))
      return [{ objs: same.map(drawn), p: w.p, n: w.n, r: w.r }]
    })
    const body = this.items.flatMap((i) => (taken.has(solid.indexOf(i)) ? [] : [this.shown.get(i.uid)?.obj ?? []].flat()))
    const { pivot, forward } = sim.chassis
    return { racer, stats: stats!, model: raceModel(body, wheels, { pivot, forward, floor: Math.min(...facts.map((w) => w.p.y - w.r)), cell }) }
  }

  /** The stats to keep with a saved model: parts by their place in data(). */
  statsToSave(): RobotStats | null {
    try {
      const stats = this.stats()
      const place = new Map(this.items.map((i, k) => [i.uid, k]))
      return stats && { ...stats, warnings: stats.warnings.map((w) => ({ ...w, parts: w.parts.map((uid) => place.get(uid)!) })) }
    } catch {
      return null // a model must never fail to save because of its stats
    }
  }

  /** Select these parts, for a warning of the stats. */
  point(uids: number[]) {
    this.cancel()
    this.select(uids.filter((uid) => this.shown.has(uid)))
  }

  /** Preview. Everything slow happens here, behind the loading card, so the first press is as smooth as the rest. */
  async startMotion() {
    if (this.busy || this.loading || this.items.length < 2) return
    this.cancel()
    this.select([])
    const wait: BuilderState['wait'] = { for: 'preview', done: 0 }
    this.wait = wait
    this.emit()
    const { items } = this
    const gone = () => this.dead || this.items !== items // left, or opened another model
    try {
      await painted()
      if (gone()) return
      const made = this.motionSim()
      let since = performance.now()
      for (const done of made.sim.warmUp()) {
        if (performance.now() - since < SHARE_MS) continue
        wait.done = done
        this.emit()
        await painted()
        if (gone()) return
        since = performance.now()
      }
      this.wait = null
      this.enterMotion(made)
    } finally {
      this.wait = null
      if (!this.dead) this.emit()
    }
  }

  private enterMotion({ sim, solid, loops, air, pistons }: ReturnType<BuilderEngine['motionSim']>) {
    this.motion = { sim, pistons, air: air.map((a) => ({ name: this.catalog.get(this.shown.get(a.uid)!.item.id)!.name, missing: a.missing, leaks: a.leaks })), uids: solid.map((i) => i.uid), loops: loops.map((i) => i.uid), held: new Map(), steer: { ahead: 0, left: 0 }, stuck: new Map(), frame: 0, last: 0, eye: new T.Vector3(), heading: 0, going: { ahead: 0, left: 0 }, top: { ahead: DRIVE_MM_S, left: TURN_RAD_S }, field: null, reach: 0 }
    if (sim.canDrive) {
      const { pivot } = sim.chassis
      const speed = Math.min(MAX_MM_S, (sim.driveInfo?.speed ?? 0) * 1000 || DRIVE_MM_S)
      this.shown.forEach((s) => { this.motion!.reach = Math.max(this.motion!.reach, Math.hypot(s.item.p.x - pivot.x, s.item.p.z - pivot.z)) })
      this.motion.top = { ahead: speed, left: Math.min(MAX_RAD_S, speed / 220) }
      this.motion.field = new Field(this.catalog.get(solid[0].id)!.s, pivot)
      this.scene.add(this.motion.field.obj)
      this.grid.visible = false
    }
    this.fit()
    this.emit()
  }

  stopMotion() {
    const m = this.motion
    if (!m) return
    cancelAnimationFrame(m.frame)
    this.resetMotion()
    if (m.field) {
      this.scene.remove(m.field.obj)
      m.field.dispose()
      this.grid.visible = true
    }
    this.motion = null
    this.shown.forEach((s) => {
      if (s.loop) return
      s.obj.position.copy(s.item.p)
      s.obj.quaternion.copy(s.item.q)
      s.obj.updateMatrixWorld(true)
    })
    this.items.forEach((i) => i.on && this.syncLoop(i))
    this.fit()
    this.emit()
  }

  resetMotion() {
    const m = this.motion
    if (!m) return
    m.sim.reset()
    m.held.clear()
    m.stuck.clear()
    m.steer = { ahead: 0, left: 0 }
    m.going = { ahead: 0, left: 0 }
    this.pose()
    this.emit()
  }

  /** Hold a control down (1 = up / open, -1 = back) or let it go (0). */
  holdControl(control: number, way: 1 | -1 | 0) {
    const m = this.motion
    if (!m) return
    if (way) m.held.set(control, way)
    else if (m.sim.controls[control].kind !== 'piston') m.held.delete(control) // a valve has two ends only: the rod goes all the way
    this.runMotion()
  }

  /** Drive: ahead and left, -1 … 1. */
  steer(ahead: number, left: number) {
    const m = this.motion
    if (!m?.sim.canDrive) return
    m.steer = { ahead, left }
    this.runMotion()
  }

  private runMotion() {
    const m = this.motion
    if (!m || m.frame) return
    m.last = performance.now()
    const tick = () => {
      m.frame = 0
      if (this.dead || this.motion !== m) return
      const now = performance.now()
      const dt = Math.min(0.04, (now - m.last) / 1000)
      m.last = now
      m.held.forEach((way, i) => {
        if (m.stuck.get(i) === way) return m.sim.controls[i].kind === 'piston' ? void m.held.delete(i) : undefined
        // a big step that hits something may still go part of the way
        if (m.sim.run(m.sim.controls[i], way, dt, BUMP_MS) || m.sim.run(m.sim.controls[i], way, dt / 4, BUMP_MS)) m.stuck.delete(i)
        else {
          m.stuck.set(i, way)
          if (m.sim.controls[i].kind === 'piston') m.held.delete(i)
        }
      })
      this.roll(m, dt)
      this.pose()
      this.emit()
      if (m.held.size || m.going.ahead || m.going.left) m.frame = requestAnimationFrame(tick)
    }
    m.frame = requestAnimationFrame(tick)
  }

  /** One frame of driving: speed up or slow down towards what is asked for, stop at the walls. */
  private roll(m: Motion, dt: number) {
    for (const k of ['ahead', 'left'] as const) {
      const off = m.steer[k] - m.going[k]
      const by = dt * PICKUP
      m.going[k] = Math.abs(off) <= by ? m.steer[k] : m.going[k] + Math.sign(off) * by
    }
    const ahead = m.going.ahead * m.top.ahead * dt
    const left = m.going.left * m.top.left * dt
    if (!ahead && !left) return
    // the wheels are solved in small turns only
    const steps = Math.ceil(Math.max(Math.abs(ahead) / 9, Math.abs(left) / 0.05))
    for (let i = 0; i < steps; i++) {
      const was = m.sim.place()
      m.sim.drive(ahead / steps, left / steps)
      if (!m.field) continue
      const now = m.sim.place()
      for (const k of ['x', 'z'] as const) {
        const room = Math.max(0, m.field.half[k] - m.reach)
        if (Math.abs(now[k]) > room && Math.abs(now[k]) > Math.abs(was[k])) now[k] = was[k]
      }
      m.sim.slip(now)
    }
  }

  /** Draw the model as the solver has it now; the camera and the floor grid go along. */
  private pose() {
    const m = this.motion!
    const world = m.sim.world()
    m.uids.forEach((uid, i) => {
      const { obj } = this.shown.get(uid)!
      obj.position.copy(world[i].p)
      obj.quaternion.copy(world[i].q)
    })
    m.pistons.forEach(({ body, rod }) => {
      const mesh = this.shown.get(m.uids[body])!.obj.getObjectByName(ROD)
      const { p, q } = world[body]
      mesh?.position.copy(world[rod].p).sub(p).applyQuaternion(q.clone().invert())
      mesh?.quaternion.copy(q).invert().multiply(world[rod].q)
    })
    m.loops.forEach((uid, i) => {
      const { loop, item } = this.shown.get(uid)! as Shown & { loop: LoopShape }
      const [a, b] = item.on!.map((wheel) => {
        const s = this.shown.get(wheel)!
        const turn = s.obj.quaternion.clone().multiply(s.item.q.clone().invert())
        const w = this.wheelOf(wheel)!
        return { name: w.name, p: w.p.sub(s.item.p).applyQuaternion(turn).add(s.obj.position), n: w.n.applyQuaternion(turn) }
      })
      loop.obj.position.copy(loop.fit(a, b, m.sim.travel[i]))
    })
    this.items.forEach((i) => LINES[i.id] && this.syncLoop(i))
    const at = m.sim.place()
    const by = at.clone().sub(m.eye)
    this.camera.position.add(by)
    this.orbit.target.add(by)
    m.eye.copy(at)
    // the camera turns with the robot, so "ahead" on the stick stays ahead on the screen
    const { pivot, heading } = m.sim.chassis
    if (heading !== m.heading) {
      const centre = pivot.add(at)
      const up = new T.Vector3(0, 1, 0)
      for (const v of [this.camera.position, this.orbit.target]) v.sub(centre).applyAxisAngle(up, heading - m.heading).add(centre)
      m.heading = heading
      this.orbit.update()
    }
    this.grid.position.x = Math.round(at.x / CELL) * CELL
    this.grid.position.z = Math.round(at.z / CELL) * CELL
    this.draw()
  }

  // ── take-apart guide ──
  /** Triangles of a part, part space (guide and overlap check). */
  private meshOf(id: string, rod?: boolean): Float32Array {
    const key = rod === undefined ? id : `${id} ${rod}`
    const known = this.triangles.get(key)
    if (known) return known
    const { scene } = this.models.get(id)!
    scene.updateMatrixWorld(true)
    const out: number[] = []
    const v = new T.Vector3()
    scene.traverse((o) => {
      const mesh = o as T.Mesh
      if (!mesh.isMesh || (rod !== undefined && rod !== (mesh.name === ROD))) return
      const pos = mesh.geometry.getAttribute('position')
      const index = mesh.geometry.index
      const count = index ? index.count : pos.count
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
        out.push(v.x, v.y, v.z)
      }
    })
    const tris = new Float32Array(out)
    this.triangles.set(key, tris)
    return tris
  }

  /** Work out the steps and show the finished model. */
  async startGuide() {
    if (this.busy || this.loading || this.items.length < 2) return
    this.cancel()
    this.select([])
    const { items } = this
    this.wait = { for: 'guide', done: 0 }
    this.emit()
    await painted()
    this.wait = null
    if (this.dead) return
    if (this.items === items) this.enterGuide()
    else this.emit()
  }

  private enterGuide() {
    const order = planGuide(
      this.items.map((i) => {
        const s = this.shown.get(i.uid)!
        // a chain has no shape of its own to get stuck with
        if (s.loop) return { id: i.id, p: s.item.p, q: i.q, joints: [], size: [1, 1, 1], tris: new Float32Array(0) }
        return { id: i.id, p: i.p, q: i.q, joints: s.joints, size: this.models.get(i.id)!.size, tris: this.meshOf(i.id), frame: FRAME.has(this.catalog.get(i.id)!.c) }
      }),
    )
    const lines = new T.LineSegments(new T.BufferGeometry(), new T.LineDashedMaterial({ color: this.highlight, dashSize: 4, gapSize: 2.5, depthTest: false, transparent: true }))
    lines.renderOrder = 8
    lines.frustumCulled = false
    this.scene.add(lines)
    const { items } = this
    const steps = stagesOf(order, (k) => items[k].id)
    const far = new Map<GuideMove, number>()
    for (const stage of steps) {
      const before: GuideMove[] = []
      for (const step of stage) {
        step.forEach((m) => {
          // behind what goes on before it in the same line
          const inWay = before.filter((b) => {
            const off = items[b.part].p.clone().sub(items[m.part].p)
            const reach = Math.max(...[b, m].map((x) => this.shown.get(items[x.part].uid)!.radius))
            return b.dir.dot(m.dir) > 0.9 && off.addScaledVector(m.dir, -off.dot(m.dir)).length() < reach
          })
          far.set(m, m.dist + Math.min(180, Math.max(0, ...inWay.map((b) => far.get(b)!))))
        })
        before.push(...step)
      }
    }
    this.guide = { steps, far, uids: items.map((i) => i.uid), at: 0, lines, frame: 0, finish: null }
    this.fit()
    this.showStep(0)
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

  /** The parts of this step at `t` of their way out (0 = all in place), one after the other, with guide lines back to their spot. */
  private float(t: number, lit = true) {
    const g = this.guide!
    const points: number[] = []
    const stage = this.floating()
    const gone = (1 - t) * (1 + GUIDE_LAG * (stage.length - 1))
    stage.forEach((step, k) => step.forEach((m) => {
      const s = this.shown.get(g.uids[m.part])
      if (!s) return
      const out = g.far.get(m)! * (1 - T.MathUtils.smootherstep(gone - GUIDE_LAG * k, 0, 1))
      s.obj.visible = true
      s.obj.position.copy(s.item.p).addScaledVector(m.dir, out)
      if (lit !== !!s.obj.userData.lit) {
        this.tint(s.obj, lit ? 'guide' : null)
        s.obj.userData.lit = lit
      }
      if (out > 0.1) for (const a of m.anchors) points.push(a.x, a.y, a.z, a.x + m.dir.x * out, a.y + m.dir.y * out, a.z + m.dir.z * out)
    }))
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
    const ms = GUIDE_MS * (1 + GUIDE_LAG * (this.floating().length - 1))
    const start = performance.now()
    const tick = () => {
      const k = Math.min(1, (performance.now() - start) / ms)
      if (k === 1) return finish()
      this.float(from + (to - from) * k)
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
      if (g.at < 1) return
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
    g.at = Math.max(0, Math.min(g.steps.length, at))
    g.steps.forEach((stage, i) => stage.flat().forEach((m) => {
      const s = this.shown.get(g.uids[m.part])
      if (s) s.obj.visible = i <= g.at
    }))
    this.float(t)
    this.emit()
  }

  // ── pointer ──
  /** −1…1 over the drawing */
  private mouse = new T.Vector2()
  private cast(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.mouse.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.mouse, this.camera)
  }

  private hit(solid = false): { uid: number; distance: number; point: T.Vector3; normal: T.Vector3 } | null {
    const objs: T.Object3D[] = []
    const ball = new T.Sphere()
    this.shown.forEach((s) => {
      ball.set(s.item.p, s.radius)
      if (s.obj.visible && !(solid && s.loop) && this.ray.ray.intersectsSphere(ball)) objs.push(s.obj)
    })
    const first = this.ray.intersectObjects(objs, true)[0]
    if (!first) return null
    let o: T.Object3D | null = first.object
    while (o && o.userData.uid === undefined) o = o.parent
    if (!o) return null
    const normal = first.face ? first.face.normal.clone().transformDirection(first.object.matrixWorld) : new T.Vector3(0, 1, 0)
    if (normal.dot(this.ray.ray.direction) > 0) normal.negate()
    return { uid: o.userData.uid, distance: first.distance, point: first.point, normal }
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
        if (s.obj.visible && s.item.p.distanceTo(found.joint.p) < s.radius + reach) near.push(...s.joints, ...this.backOf(s, found.joint))
      })
      g.target = { ...found, near }
    } else {
      g.target = null
      this.floorPlane.constant = -g.lift
      g.floor = this.floorUnder(ray)
    }
    this.dots.geometry.dispose()
    this.dots.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(dots, 3))
    this.dots.visible = dots.length > 0
    this.place()
  }

  /** The floor under the pointer. Near and above the horizon that is endlessly far (or nowhere): then as far as the part can still be seen. */
  private floorUnder(ray: T.Ray): T.Vector3 {
    const eye = this.camera.position
    const most = Math.max(600, eye.distanceTo(this.orbit.target) * 2.5)
    const flat = new T.Vector3(ray.direction.x, 0, ray.direction.z)
    const spot = ray.intersectPlane(this.floorPlane, new T.Vector3())
    const away = spot && Math.hypot(spot.x - eye.x, spot.z - eye.z)
    if (spot && away! <= most) return spot
    return flat.normalize().multiplyScalar(most).add(eye).setY(-this.floorPlane.constant)
  }

  private queued = 0
  private onMove = (e: PointerEvent) => {
    if (this.bend || this.lining) {
      this.pointer = { x: e.clientX, y: e.clientY }
      if (this.queued) return
      this.queued = requestAnimationFrame(() => {
        this.queued = 0
        if (!this.pointer || this.dead) return
        if (!this.lining) return this.bendTo(this.pointer.x, this.pointer.y)
        this.cast(this.pointer.x, this.pointer.y)
        this.bench?.point(this.ray, this.mouse, false)
      })
      return
    }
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
    this.dropBend(false)
    if (this.lining) this.orbit.enabled = true
    this.lining = false
    this.down = null
  }

  private onUp = (e: PointerEvent) => {
    const d = this.down
    if (this.lining) this.bench?.release()
    if (this.bend) this.bendTo(e.clientX, e.clientY) // the last move may not be drawn yet
    const bent = this.dropBend(true)
    this.onCancel()
    if (bent || this.bench || this.locked) return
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
      const step = this.guide.steps.findIndex((s) => s.flat().some((m) => m.part === part))
      if (step === this.guide.at) this.stepGuide(1)
      else if (step >= 0) {
        this.showStep(step, 0)
        this.animate(0, 1, () => {})
      }
      return
    }
    if (this.motion) return
    if (this.looping) return hit ? this.pickWheel(hit.uid) : undefined
    if (this.wiring) return this.pickPlug(e.clientX, e.clientY, hit)
    const thin = e.pointerType === 'mouse' ? null : this.lineNear(e.clientX, e.clientY, hit)
    if (thin !== null) return this.select([thin])
    if (!hit) return this.select([])
    const many = e.shiftKey || e.metaKey || e.ctrlKey
    if (!many) return this.select([hit.uid])
    this.select(this.selected.has(hit.uid) ? Array.from(this.selected).filter((u) => u !== hit.uid) : [...Array.from(this.selected), hit.uid])
  }
}
