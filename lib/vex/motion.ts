// lib/vex/motion.ts — how a model moves when its motors turn, as pure maths. Used by components/vex/builder/engine.ts.
// 1. Parts that cannot move against each other become one body (two pins between them, a gear on a square shaft …).
// 2. What is left are hinges, meshing gears, chains, belts and motors. Every step solves for the small turn of each body that keeps the
//    hinges together, lets the teeth roll on each other and turns the motor (least squares, so linkages with closed loops
//    such as a four-bar lift, and two motors on one lift, work without special cases).
// 3. Motors that turn together are one control: lift, claw, drivetrain or just "a motor".

import { Quaternion, Vector3 } from 'three'
import { overlaps, type Solid } from './collide'
import { loopRadius, LOOPS, teethOf, wheelAxis } from './loops'
import { isJoined, joinMode, type Joint } from './snap'

export interface MotionPart {
  name: string
  /** catalogue category */
  c: string
  p: Vector3
  q: Quaternion
  /** world joints */
  joints: Joint[]
  /** outer box, part space, mm */
  size: number[]
  tris: Float32Array
  /** bends in real life: never stops anything */
  soft: boolean
}
export interface Pose {
  p: Vector3
  q: Quaternion
}
/** Chain or belt over two parts (places in the list). */
export interface MotionLoop {
  id: string
  a: number
  b: number
}
/** Air cylinder: its rod is a part of its own that slides along `n` (world, the way it comes out). */
export interface MotionPiston {
  body: number
  rod: number
  p: Vector3
  n: Vector3
  stroke: number
  /** valve that works it; null = no air, it holds still */
  valve: number | null
}
export type ControlKind = 'lift' | 'claw' | 'spin' | 'piston'
/** One pair of the way the power goes: driver → driven, teeth (belt: pulley mm). */
export interface Stage {
  kind: 'gear' | 'chain' | 'belt'
  from: number
  to: number
}
export interface Control {
  kind: ControlKind
  /** motor turned by the solver; the others of the group follow */
  drive: number
  /** 1 or -1: way to turn the motor for up / open */
  sign: number
  /** motor speed, rad/s */
  speed: number
  motors: number
  /** motors (numbers of the solver) that turn with it */
  group: number[]
  /** gears, chains and belts between the motor and what it moves */
  train: Stage[]
  /** turns of the motor for one turn of what it moves */
  ratio: number
  /** full speed of what it moves, turns per minute (0 = motor not known) */
  rpm: number
  /** cylinder: how far the rod comes out, mm */
  stroke?: number
}
export interface DriveInfo {
  motors: number
  train: Stage[]
  ratio: number
  rpm: number
  /** full speed on the floor, m/s */
  speed: number
}

interface Slide extends MotionPiston {
  a: number
  b: number
  /** how far the rod should be out now */
  want: number
}
interface Line {
  p: Vector3
  n: Vector3
}
interface Link extends Line {
  a: number
  b: number
  kind: 'hinge' | 'lock' | 'drive'
}
interface Hinge extends Line {
  a: number
  b: number
}
interface Drive extends Hinge {
  /** part number of the motor */
  motor: number
}
interface Mesh {
  a: number
  b: number
  kind: Stage['kind']
  ta: number
  tb: number
  /** centres and axis at rest, pitch radii */
  pa: Vector3
  pb: Vector3
  n: Vector3
  ra: number
  rb: number
}
interface Wheel {
  body: number
  p: Vector3
  n: Vector3
  r: number
}
interface Body {
  parts: number[]
  /** middle at rest */
  c: Vector3
  /** now: middle and turn since rest */
  p: Vector3
  q: Quaternion
}
/** One equation: sum of (turn · w + shift · v) over two bodies = b */
interface Row {
  a: number
  b: number
  wa: Vector3
  va: Vector3
  wb: Vector3
  vb: Vector3
  rhs: number
}

const SAME = 0.6 // mm: two axes this close are one
const MODULE = 1.0583 // VEX gears: pitch diameter = teeth × this (IQ and V5 alike)
const ARM = 50 // mm: how much a radian counts next to a mm
const SPAN = 25 // mm: hinges are held at two points this far from their middle
const SLACK = 0.8 // mm a hinge may open before the move counts as impossible
const LIFT_MM_S = 260
const CLAW_MM_S = 90
const SPIN_RAD_S = 4
const PISTON_MM_S = 160
const FLOOR = -0.6
/** Parts are checked again once they moved this far against each other, mm */
const STEP_MM = 1.6

const lineKey = (a: Line, b: Line) => {
  if (Math.abs(a.n.dot(b.n)) < 0.999) return false
  const d = b.p.clone().sub(a.p)
  return d.addScaledVector(a.n, -d.dot(a.n)).length() < SAME
}
/** Turns per minute at full speed */
const rpmOf = (p: MotionPart) => (/6:1/.test(p.name) ? 600 : /36:1/.test(p.name) ? 100 : /18:1|5\.5W/.test(p.name) ? 200 : p.joints[0]?.f === 'iq' ? 120 : 0)
/** Turning on the spot changes nothing for these */
const ROUND = /Wheel|Tire|Hub|Gear|Sprocket|Pulley|Shaft|Spacer|Collar|Insert|Washer|Nut|Screw|Standoff|Pin\b/
const isMotor = (p: MotionPart) => p.c === 'electronics' && /Motor/.test(p.name)
const teeth = (p: MotionPart) => (p.c === 'gear' && /Gear/.test(p.name) && !/Rack|Worm|Bevel|Crown|Differential/.test(p.name) ? teethOf(p.name) : 0)

class Groups {
  private up: number[]
  constructor(n: number) {
    this.up = Array.from({ length: n }, (_, i) => i)
  }
  of(i: number): number {
    while (this.up[i] !== i) i = this.up[i] = this.up[this.up[i]]
    return i
  }
  join(a: number, b: number) {
    this.up[this.of(b)] = this.of(a)
  }
}

export class MotionSim {
  controls: Control[] = []
  /** the model has wheels on the floor that a motor turns */
  canDrive = false
  /** what turns the wheels */
  driveInfo: DriveInfo | null = null
  /** how far each chain or belt has run, mm (same order as the loops given) */
  travel: number[] = []
  private bodies: Body[] = []
  private bodyOf: number[] = []
  private hinges: Hinge[] = []
  private drives: Drive[] = []
  private slides: Slide[] = []
  private meshes: Mesh[] = []
  private belts: (Mesh | null)[] = []
  private wheels: Wheel[] = []
  /** motors that turn the wheels on the floor */
  private wheelDrives = new Set<number>()
  private base = 0
  private forward = new Vector3(0, 0, 1)
  /** pairs of parts that already touch too deep at rest */
  private ignore = new Set<number>()
  private known = new Set<number>()
  /** chassis on the floor */
  private at = new Vector3()
  private heading = 0
  private pivot = new Vector3()

  constructor(private parts: MotionPart[], private loops: MotionLoop[] = [], private pistons: MotionPiston[] = []) {
    this.travel = loops.map(() => 0)
    this.group()
    this.findControls()
  }

  // ── 1. bodies ──
  private group() {
    const { parts } = this
    const n = parts.length
    const radius = parts.map((p) => Math.hypot(p.size[0], p.size[1], p.size[2]) / 2)
    const links: Link[] = []
    const flat: [number, number][] = []
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        if (parts[a].p.distanceTo(parts[b].p) > radius[a] + radius[b] + 1) continue
        const found: Link[] = []
        let touching = false
        for (const x of parts[a].joints) {
          for (const y of parts[b].joints) {
            const mode = joinMode(x, y)
            if (!mode || !isJoined(x, y)) continue
            if (mode === 'flush') {
              touching = true
              continue
            }
            const rod = x.k === 2 || x.k === 3 ? x : y
            const hole = rod === x ? y : x
            const [rodPart, holePart] = rod === x ? [parts[a], parts[b]] : [parts[b], parts[a]]
            let kind: Link['kind'] = 'hinge'
            if (mode === 'ring' || mode === 'dock') kind = 'lock'
            else if (mode === 'axle' && isMotor(holePart)) kind = 'drive'
            else if (mode === 'axle' && ((hole.k === 1 && hole.r <= rod.r * 1.15) || /Collar/.test(holePart.name))) kind = 'lock'
            else if (/\bNut\b/.test(holePart.name) || /\bNut\b/.test(rodPart.name)) kind = 'lock'
            const link: Link = { a, b, kind, p: rod.p, n: rod.n }
            if (!found.some((f) => f.kind === kind && lineKey(f, link))) found.push(link)
          }
        }
        links.push(...found)
        if (touching && !found.length) flat.push([a, b])
      }
    }

    const g = new Groups(n)
    links.forEach((l) => l.kind === 'lock' && g.join(l.a, l.b))
    const loose = links.filter((l) => l.kind !== 'lock')
    /** lines each body hangs on, and who is at the other end */
    const around = () => {
      const m = new Map<number, { line: Line; to: number; drive: boolean; slide?: boolean }[]>()
      for (const l of loose) {
        const a = g.of(l.a)
        const b = g.of(l.b)
        if (a === b) continue
        for (const [x, y] of [[a, b], [b, a]]) m.set(x, [...(m.get(x) ?? []), { line: l, to: y, drive: l.kind === 'drive' }])
      }
      for (const s of this.pistons) {
        const [a, b] = [g.of(s.body), g.of(s.rod)]
        if (a !== b) for (const [x, y] of [[a, b], [b, a]]) m.set(x, [...(m.get(x) ?? []), { line: s, to: y, drive: false, slide: true }])
      }
      return m
    }
    /** everything it hangs on is one line: pins, shafts, spacers, wheels */
    const single = (list: { line: Line }[]) => list.every((x) => lineKey(x.line, list[0].line))

    for (let again = true; again; ) {
      again = false
      const near = around()
      const pairs = new Map<string, { a: number; b: number; lines: Line[] }>()
      const add = (a: number, b: number, line: Line) => {
        if (a === b) return
        const key = a < b ? `${a}-${b}` : `${b}-${a}`
        const pair = pairs.get(key) ?? { a, b, lines: [] }
        if (!pair.lines.some((x) => lineKey(x, line))) pair.lines.push(line)
        pairs.set(key, pair)
      }
      near.forEach((list, body) => {
        list.forEach((x) => add(body, x.to, x.line))
        if (single(list)) list.forEach((x, i) => list.slice(i + 1).forEach((y) => add(x.to, y.to, x.line)))
      })
      pairs.forEach(({ a, b, lines }) => {
        if (lines.length < 2 || g.of(a) === g.of(b)) return
        g.join(a, b)
        again = true
      })
    }

    // Spacers and wheels turn with the pin or shaft they sit on …
    for (let again = true; again; ) {
      again = false
      const near = around()
      near.forEach((list, body) => {
        if (again || !single(list)) return
        const mate = list.find((x) => !x.drive && !x.slide && x.to !== body && single(near.get(x.to)!))
        if (!mate) return
        g.join(body, mate.to)
        again = true
      })
    }
    // … and a plain pin or screw belongs to the biggest part on it
    const rolling = new Set<number>()
    parts.forEach((p, i) => { if (p.joints.some((j) => j.k === 3) || p.c === 'wheel' || p.c === 'gear') rolling.add(g.of(i)) })
    const weight = new Map<number, number>()
    parts.forEach((p, i) => weight.set(g.of(i), (weight.get(g.of(i)) ?? 0) + p.size[0] * p.size[1] * p.size[2]))
    around().forEach((list, body) => {
      if (!single(list) || rolling.has(body)) return
      const host = list.filter((x) => !x.slide).sort((x, y) => (weight.get(y.to) ?? 0) - (weight.get(x.to) ?? 0))[0]
      if (host) g.join(host.to, body)
    })

    // Chassis: where the brain is, else the body with most motors, else the biggest
    const count = new Map<number, number>()
    parts.forEach((p, i) => count.set(g.of(i), (count.get(g.of(i)) ?? 0) + 1 + (isMotor(p) ? 1000 : 0) + (/Brain$|Brain \(/.test(p.name) ? 1e6 : 0)))
    const chassis = Array.from(count).sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0
    // Laid on without a pin → goes with what it lies on; not connected at all → goes with the chassis
    for (let again = true; again; ) {
      again = false
      const near = around()
      for (const [a, b] of flat) {
        const [x, y] = [g.of(a), g.of(b)]
        if (x === y || (near.has(x) && near.has(y))) continue
        g.join(near.has(x) || x === g.of(chassis) ? x : y, near.has(x) || x === g.of(chassis) ? y : x)
        again = true
        break
      }
    }
    // Of each loose heap only the biggest part is held, so what it carries (an arm, the rod of a cylinder) still moves.
    const rods = new Set(this.pistons.map((s) => s.rod))
    const heavy = parts.map((_, i) => i).sort((x, y) => Number(rods.has(x)) - Number(rods.has(y)) || parts[y].size[0] * parts[y].size[1] * parts[y].size[2] - parts[x].size[0] * parts[x].size[1] * parts[x].size[2])
    const near = around()
    const reached = new Set<number>()
    const flood = (from: number) => {
      const todo = [from]
      reached.add(from)
      while (todo.length) for (const x of near.get(todo.pop()!) ?? []) if (!reached.has(x.to)) {
        reached.add(x.to)
        todo.push(x.to)
      }
    }
    flood(g.of(chassis))
    const held: number[] = []
    for (const i of heavy) if (!reached.has(g.of(i))) {
      held.push(i)
      flood(g.of(i))
    }
    held.forEach((i) => g.join(chassis, i))

    const index = new Map<number, number>()
    parts.forEach((_, i) => {
      const root = g.of(i)
      if (!index.has(root)) {
        index.set(root, this.bodies.length)
        this.bodies.push({ parts: [], c: new Vector3(), p: new Vector3(), q: new Quaternion() })
      }
      this.bodyOf[i] = index.get(root)!
      this.bodies[this.bodyOf[i]].parts.push(i)
    })
    for (const b of this.bodies) {
      b.parts.forEach((i) => b.c.add(parts[i].p))
      b.c.divideScalar(b.parts.length)
      b.p.copy(b.c)
    }
    this.base = this.bodyOf[chassis]
    for (const l of loose) {
      const a = this.bodyOf[l.a]
      const b = this.bodyOf[l.b]
      if (a === b) continue
      if (l.kind === 'drive') {
        const motor = isMotor(parts[l.a]) ? l.a : l.b
        const shaft = motor === l.a ? b : a
        if (!this.drives.some((d) => d.motor === motor)) this.drives.push({ motor, a: this.bodyOf[motor], b: shaft, p: l.p, n: l.n })
      }
      if (!this.hinges.some((h) => ((h.a === a && h.b === b) || (h.a === b && h.b === a)) && lineKey(h, l))) this.hinges.push({ a, b, p: l.p, n: l.n })
    }

    for (const s of this.pistons) {
      const [a, b] = [this.bodyOf[s.body], this.bodyOf[s.rod]]
      this.ignore.add(Math.min(s.body, s.rod) * n + Math.max(s.body, s.rod))
      if (a !== b) this.slides.push({ ...s, a, b, want: 0 })
    }

    // Gears in mesh
    const gears = parts.flatMap((p, i) => {
      const t = teeth(p)
      const axis = p.joints.filter((j) => j.k === 1 || j.k === 4).sort((x, y) => x.p.distanceTo(p.p) - y.p.distanceTo(p.p))[0]
      if (!t || !axis) return []
      const middle = axis.p.clone().addScaledVector(axis.n, p.p.clone().sub(axis.p).dot(axis.n))
      const thick = Math.abs(axis.n.clone().applyQuaternion(p.q.clone().invert()).dot(new Vector3(p.size[0], p.size[1], p.size[2])))
      return [{ i, r: (t * MODULE) / 2, p: middle, n: axis.n, thick }]
    })
    gears.forEach((x, k) => {
      for (const y of gears.slice(k + 1)) {
        const [a, b] = [this.bodyOf[x.i], this.bodyOf[y.i]]
        if (a === b || Math.abs(x.n.dot(y.n)) < 0.999) continue
        const d = y.p.clone().sub(x.p)
        const off = d.dot(x.n)
        d.addScaledVector(x.n, -off)
        if (Math.abs(d.length() - x.r - y.r) > 1.2 || Math.abs(off) > (x.thick + y.thick) / 2 - 1) continue
        this.meshes.push({ a, b, kind: 'gear', ta: teeth(this.parts[x.i]), tb: teeth(this.parts[y.i]), pa: x.p.clone(), pb: x.p.clone().add(d), n: x.n.clone(), ra: x.r, rb: y.r })
      }
    })

    // Chains and belts: both wheels pass the same length of it
    this.loops.forEach(({ id, a, b }) => {
      const spec = LOOPS[id]
      const [x, y] = [parts[a], parts[b]].map((p) => wheelAxis(p.p, p.joints))
      if (!spec || !x || !y) return this.belts.push(null)
      const d = y.p.clone().sub(x.p)
      const [ra, rb] = [loopRadius(spec, parts[a].name), loopRadius(spec, parts[b].name)]
      const teeth = spec.kind === 'chain'
      const belt: Mesh = { a: this.bodyOf[a], b: this.bodyOf[b], kind: spec.kind, ta: teeth ? teethOf(parts[a].name) : ra * 2, tb: teeth ? teethOf(parts[b].name) : rb * 2, pa: x.p, pb: x.p.clone().add(d.addScaledVector(x.n, -d.dot(x.n))), n: x.n, ra, rb }
      this.belts.push(belt)
    })

    // Wheels that stand on the floor
    const low = (p: MotionPart) => p.p.y - Math.max(...p.size) / 2
    const floor = Math.min(...parts.map((p) => (p.c === 'wheel' ? low(p) : Infinity)))
    const upright = parts.filter((p) => p.c === 'wheel' && low(p) < floor + 3)
    for (const p of upright) {
      const body = this.bodyOf[parts.indexOf(p)]
      const h = this.hinges.find((x) => (x.a === body && x.b === this.base) || (x.b === body && x.a === this.base))
      if (!h || Math.abs(h.n.y) > 0.1) continue
      const r = Math.max(...p.size) / 2
      if (this.wheels.some((w) => w.body === body && w.p.distanceTo(p.p) < r / 2)) continue
      this.wheels.push({ body, p: p.p.clone(), n: h.n.clone(), r })
    }
  }

  // ── 2. one step ──
  /** A point / direction that belongs to body `b` at rest, where it is now. */
  private now(b: number, rest: Vector3) {
    const { c, p, q } = this.bodies[b]
    return rest.clone().sub(c).applyQuaternion(q).add(p)
  }
  private dir(b: number, rest: Vector3) {
    return rest.clone().applyQuaternion(this.bodies[b].q)
  }

  /** Speed of `at` along `d`, body a minus body b, has to be `rhs`. */
  private pointRow(a: number, b: number, at: Vector3, d: Vector3, rhs: number, w = 1): Row {
    const ra = at.clone().sub(this.bodies[a].p).cross(d)
    const rb = at.clone().sub(this.bodies[b].p).cross(d)
    return { a, b, wa: ra.multiplyScalar(w), va: d.clone().multiplyScalar(w), wb: rb.multiplyScalar(-w), vb: d.clone().multiplyScalar(-w), rhs: rhs * w }
  }
  /** Point `pa` of body a and point `pb` of body b move equally fast along `d`. */
  private strandRow(a: number, b: number, pa: Vector3, pb: Vector3, d: Vector3): Row {
    const ra = pa.sub(this.bodies[a].p).cross(d)
    const rb = pb.sub(this.bodies[b].p).cross(d)
    return { a, b, wa: ra, va: d.clone(), wb: rb.negate(), vb: d.clone().negate(), rhs: 0 }
  }
  /** Turn of a against b around `n` has to be `rhs`. */
  private turnRow(a: number, b: number, n: Vector3, rhs: number, w: number): Row {
    const z = new Vector3()
    return { a, b, wa: n.clone().multiplyScalar(w), va: z, wb: n.clone().multiplyScalar(-w), vb: z, rhs: rhs * w }
  }

  private hingeRows(rows: Row[], friction: boolean): number {
    let worst = 0
    for (const h of this.hinges) {
      for (const s of [-SPAN, SPAN]) {
        const rest = h.p.clone().addScaledVector(h.n, s)
        const pa = this.now(h.a, rest)
        const pb = this.now(h.b, rest)
        const gap = pb.clone().sub(pa)
        worst = Math.max(worst, gap.length())
        for (const d of [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]) rows.push(this.pointRow(h.a, h.b, pa.clone().lerp(pb, 0.5), d, gap.dot(d)))
      }
      if (friction) rows.push(this.turnRow(h.a, h.b, this.dir(h.a, h.n), 0, 0.02))
    }
    for (const s of this.slides) {
      const out = this.dir(s.a, s.n)
      const side = new Vector3(out.y, out.z, out.x).cross(out).normalize()
      const up = out.clone().cross(side)
      for (const at of [-SPAN, SPAN]) {
        const rest = s.p.clone().addScaledVector(s.n, at)
        const pa = this.now(s.a, rest)
        const gap = this.now(s.b, rest).sub(pa)
        const off = gap.dot(out) - s.want
        worst = Math.max(worst, Math.abs(gap.dot(side)), Math.abs(gap.dot(up)), Math.abs(off))
        const middle = pa.clone().addScaledVector(gap, 0.5)
        for (const [d, miss] of [[side, gap.dot(side)], [up, gap.dot(up)], [out, off]] as const) rows.push(this.pointRow(s.a, s.b, middle, d, miss))
      }
      if (friction) rows.push(this.turnRow(s.a, s.b, out, 0, 0.02))
    }
    return worst
  }

  private meshRows(rows: Row[]) {
    for (const m of this.meshes) {
      const pa = this.now(m.a, m.pa)
      const pb = this.now(m.b, m.pb)
      const d = pb.clone().sub(pa).normalize()
      const n = this.dir(m.a, m.n)
      rows.push(this.pointRow(m.a, m.b, pa.addScaledVector(d, m.ra), n.cross(d).normalize(), 0))
    }
    for (const m of this.belts) {
      if (!m || m.a === m.b) continue
      // the pulling side: same speed along it where it leaves one wheel and where it meets the other
      const pa = this.now(m.a, m.pa)
      const pb = this.now(m.b, m.pb)
      const n = this.dir(m.a, m.n)
      const x = pb.clone().sub(pa)
      const lean = Math.asin(Math.max(-1, Math.min(1, (m.ra - m.rb) / (x.length() || 1))))
      x.normalize()
      const out = x.clone().multiplyScalar(Math.sin(lean)).addScaledVector(n.clone().cross(x), -Math.cos(lean))
      const along = n.clone().cross(out).normalize()
      rows.push(this.strandRow(m.a, m.b, pa.addScaledVector(out, m.ra), pb.addScaledVector(out, m.rb), along))
    }
  }

  private solve(rows: Row[]) {
    const n = this.bodies.length * 6
    const A = new Float64Array(n * n)
    const y = new Float64Array(n)
    const col = new Int32Array(12)
    const val = new Float64Array(12)
    for (const r of rows) {
      let k = 0
      for (const [body, w, v] of [[r.a, r.wa, r.va], [r.b, r.wb, r.vb]] as const) {
        if (body === this.base) continue
        const o = body * 6
        for (const [i, x] of [w.x / ARM, w.y / ARM, w.z / ARM, v.x, v.y, v.z].entries()) {
          if (!x) continue
          col[k] = o + i
          val[k++] = x
        }
      }
      for (let i = 0; i < k; i++) {
        y[col[i]] += val[i] * r.rhs
        for (let j = 0; j < k; j++) A[col[i] * n + col[j]] += val[i] * val[j]
      }
    }
    for (let i = 0; i < n; i++) A[i * n + i] += 1e-7
    // Cholesky
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let s = A[i * n + j]
        for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k]
        A[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / A[j * n + j]
      }
    }
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < i; k++) y[i] -= A[i * n + k] * y[k]
      y[i] /= A[i * n + i]
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let k = i + 1; k < n; k++) y[i] -= A[k * n + i] * y[k]
      y[i] /= A[i * n + i]
    }
    this.bodies.forEach((b, k) => {
      if (k === this.base) return
      const w = new Vector3(y[k * 6], y[k * 6 + 1], y[k * 6 + 2]).divideScalar(ARM)
      const a = w.length()
      b.p.add(new Vector3(y[k * 6 + 3], y[k * 6 + 4], y[k * 6 + 5]))
      if (a > 1e-9) b.q.premultiply(new Quaternion().setFromAxisAngle(w.divideScalar(a), a)).normalize()
    })
  }

  private save() {
    return this.bodies.map((b) => ({ p: b.p.clone(), q: b.q.clone() }))
  }
  private restore(s: Pose[]) {
    this.bodies.forEach((b, i) => {
      b.p.copy(s[i].p)
      b.q.copy(s[i].q)
    })
  }

  /** Turn motors by these angles (rad). False = the mechanism does not let them; nothing moved. */
  private turn(angles: Map<number, number>, wheels?: (w: Wheel) => number): boolean {
    const before = this.save()
    const rows: Row[] = []
    this.hingeRows(rows, true)
    this.meshRows(rows)
    angles.forEach((angle, i) => {
      const d = this.drives[i]
      rows.push(this.turnRow(d.b, d.a, this.dir(d.a, d.n), angle, 20))
    })
    if (wheels) for (const w of this.wheels) rows.push(this.turnRow(w.body, this.base, w.n, wheels(w), 20))
    this.solve(rows)
    for (let i = 0; i < 2; i++) {
      const fix: Row[] = []
      this.hingeRows(fix, false)
      this.meshRows(fix)
      // the motors keep their turn while the hinges are pulled together
      this.drives.forEach((d, k) => angles.has(k) && fix.push(this.turnRow(d.b, d.a, this.dir(d.a, d.n), 0, 20)))
      this.solve(fix)
    }
    if (this.hingeRows([], false) < SLACK) {
      this.belts.forEach((m, k) => { if (m) this.travel[k] += this.spun(before[m.a], this.bodies[m.a], this.dir(m.a, m.n)) * m.ra })
      return true
    }
    this.restore(before)
    return false
  }

  /** Turn around `n` between two poses, radians. */
  private spun(from: Pose, to: Pose, n: Vector3) {
    const d = to.q.clone().multiply(from.q.clone().invert())
    return 2 * Math.atan2(d.x * n.x + d.y * n.y + d.z * n.z, d.w)
  }

  /** Way of the power from a motor to a body: the pairs of wheels it goes through. */
  private trainTo(drive: number, goal: number): Stage[] {
    const start = this.drives[drive].b
    const from = new Map<number, { back: number; stage: Stage } | null>([[start, null]])
    const todo = [start]
    while (todo.length && !from.has(goal)) {
      const at = todo.shift()!
      for (const m of [...this.meshes, ...this.belts]) {
        if (!m || (m.a !== at && m.b !== at)) continue
        const next = m.a === at ? m.b : m.a
        if (from.has(next)) continue
        from.set(next, { back: at, stage: { kind: m.kind, from: m.a === at ? m.ta : m.tb, to: m.a === at ? m.tb : m.ta } })
        todo.push(next)
      }
    }
    const out: Stage[] = []
    for (let step = from.get(goal); step; step = from.get(step.back)) out.unshift(step.stage)
    return out
  }

  // ── 3. controls ──
  private findControls() {
    const rest = this.save()
    const small = 0.05
    const taken = new Set<number>()
    const moves = this.parts.map((p) => p.p.clone())
    this.drives.forEach((_, i) => {
      if (taken.has(i)) return
      taken.add(i)
      const ok = this.turn(new Map([[i, small]]))
      if (!ok) return
      const spins = () => this.bodies.map((b) => 2 * Math.asin(Math.min(1, Math.hypot(b.q.x, b.q.y, b.q.z))))
      let spin = spins()
      const group = [i]
      this.drives.forEach((d, k) => {
        if (k !== i && spin[d.b] > small * 0.05 && !taken.has(k)) {
          taken.add(k)
          group.push(k)
        }
      })
      // once more with all other motors holding still, as they do in run()
      this.restore(rest)
      const held = new Map<number, number>([[i, small]])
      this.drives.forEach((_, k) => { if (!group.includes(k)) held.set(k, 0) })
      if (!this.turn(held)) return
      spin = spins()
      if (this.wheels.some((w) => spin[w.body] > small * 0.02)) {
        this.canDrive = true
        group.forEach((k) => this.wheelDrives.add(k))
        const w = this.wheels.filter((x) => spin[x.body] > small * 0.02).sort((x, y) => spin[y.body] - spin[x.body])[0]
        const ratio = small / spin[w.body]
        const rpm = rpmOf(this.parts[this.drives[i].motor]) / ratio
        const motors = (this.driveInfo?.motors ?? 0) + group.length
        this.driveInfo = { motors, ratio, rpm, train: this.trainTo(i, w.body), speed: (rpm / 60) * 2 * Math.PI * w.r / 1000 }
        this.restore(rest)
        return
      }
      // how far each part went, shafts and gears aside
      let up = 0
      let way = 0
      let fast = 0
      this.poses().forEach((pose, k) => {
        if (this.bodyOf[k] === this.base) return
        const d = pose.p.sub(moves[k])
        up += d.y
        way += d.length()
        const reach = Math.max(...this.parts[k].size) / 2
        fast = Math.max(fast, d.length() + spin[this.bodyOf[k]] * reach)
      })
      const turning = this.bodies.map((b, k) => ({ k, axis: new Vector3(b.q.x, b.q.y, b.q.z).multiplyScalar(Math.sign(b.q.w) || 1), n: b.parts.length })).filter((b) => b.k !== this.base && spin[b.k] > small * 0.02 && b.n > 3)
      const pair = turning.flatMap((x, a) => turning.slice(a + 1).filter((y) => x.axis.dot(y.axis) < -0.9 * x.axis.length() * y.axis.length() && Math.abs(spin[x.k] / spin[y.k] - 1) < 0.1).map((y) => [x.k, y.k]))[0]
      let kind: ControlKind = 'spin'
      let sign = 1
      if (Math.abs(up) > way * 0.35 && way > small) {
        kind = 'lift'
        sign = Math.sign(up)
      } else if (pair) {
        kind = 'claw'
        const [x, y] = pair.map((k) => this.bodies[k])
        sign = Math.sign(x.p.distanceTo(y.p) - x.c.distanceTo(y.c)) || 1
      }
      // what it moves in the end: the turning body that reaches furthest, for a lone motor the last wheel of its train
      const reach = (k: number) => Math.max(...this.bodies[k].parts.map((x) => this.parts[x].p.distanceTo(this.bodies[k].c) + Math.max(...this.parts[x].size) / 2)) * (this.hinges.some((h) => (h.a === k && h.b === this.base) || (h.b === k && h.a === this.base)) ? 1 : 0.5)
      const end = this.bodies.map((_, k) => k).filter((k) => k !== this.base && spin[k] > small * 0.002).sort((x, y) => reach(y) - reach(x))[0] ?? this.drives[i].b
      const ratio = small / Math.max(spin[end], 1e-6)
      const speed = kind === 'spin' ? SPIN_RAD_S : ((kind === 'lift' ? LIFT_MM_S : CLAW_MM_S) * small) / Math.max(fast, 1e-3)
      this.controls.push({ kind, drive: i, sign, speed: Math.min(speed, 40), motors: group.length, group, train: this.trainTo(i, end), ratio, rpm: rpmOf(this.parts[this.drives[i].motor]) / ratio })
      this.restore(rest)
    })
    this.restore(rest)
    const order: ControlKind[] = ['lift', 'claw', 'piston', 'spin']
    // one control per valve
    for (const valve of Array.from(new Set(this.slides.flatMap((s) => (s.valve === null ? [] : [s.valve]))))) {
      const group = this.slides.flatMap((s, i) => (s.valve === valve ? [i] : []))
      this.controls.push({ kind: 'piston', drive: -1, sign: 1, speed: PISTON_MM_S, motors: 0, group, train: [], ratio: 1, rpm: 0, stroke: Math.max(...group.map((i) => this.slides[i].stroke)) })
    }
    this.controls.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))

    if (!this.wheels.length) return
    this.wheels.forEach((w) => this.pivot.addScaledVector(w.p, 1 / this.wheels.length))
    this.forward = new Vector3(0, 1, 0).cross(this.wheels[0].n).normalize()
    // front = the side its arm or claw is on
    const lean = new Vector3()
    this.bodies.forEach((b, i) => { if (i !== this.base && !this.wheels.some((w) => w.body === i)) lean.addScaledVector(b.c.clone().sub(this.pivot), b.parts.length) })
    const side = lean.dot(this.forward)
    if (Math.abs(side) > 1 ? side < 0 : this.forward.z + this.forward.x < 0) this.forward.negate()
  }

  /** Run a control for `dt` seconds, way = 1 (up, open) or -1. False = it cannot go further. */
  run(control: Control, way: number, dt: number): boolean {
    if (control.kind === 'piston') return this.push(control, way, dt)
    const before = this.save()
    const angles = new Map(this.drives.map((_, k) => [k, 0]))
    control.group.forEach((k) => angles.delete(k)) // motors of the same mechanism follow, all others hold
    angles.set(control.drive, control.sign * control.speed * way * dt)
    const ran = [...this.travel]
    if (!this.turn(angles)) return false
    if (!this.bumps(before)) return true
    this.restore(before)
    this.travel = ran
    return false
  }

  /** Air into one side of the cylinders of a valve; the motors hold. */
  private push({ group, speed }: Control, way: number, dt: number): boolean {
    const before = this.save()
    const was = this.slides.map((s) => s.want)
    group.forEach((i) => {
      const s = this.slides[i]
      s.want = Math.min(s.stroke, Math.max(0, s.want + way * speed * dt))
    })
    if (group.every((i) => Math.abs(this.slides[i].want - was[i]) < 1e-6)) return false
    const ran = [...this.travel]
    if (this.turn(new Map(this.drives.map((_, k) => [k, 0]))) && !this.bumps(before)) return true
    this.restore(before)
    this.travel = ran
    this.slides.forEach((s, i) => { s.want = was[i] })
    return false
  }

  /** Drive: `ahead` in mm, `left` in radians. The wheels roll as far as the floor under them goes by. */
  drive(ahead: number, left: number) {
    const up = new Vector3(0, 1, 0)
    const hold = new Map(this.drives.flatMap((_, k) => (this.wheelDrives.has(k) ? [] : [[k, 0] as [number, number]])))
    this.turn(hold, (w) => {
      const move = this.forward.clone().multiplyScalar(ahead).add(up.clone().cross(w.p.clone().sub(this.pivot)).multiplyScalar(left))
      return move.dot(w.n.clone().cross(up)) / w.r
    })
    this.heading += left / 2
    this.at.add(this.forward.clone().applyAxisAngle(up, this.heading).multiplyScalar(ahead))
    this.heading += left / 2
  }

  reset() {
    this.bodies.forEach((b) => {
      b.p.copy(b.c)
      b.q.identity()
    })
    this.travel = this.loops.map(() => 0)
    this.slides.forEach((s) => { s.want = 0 })
    this.checked.clear()
    this.at.set(0, 0, 0)
    this.heading = 0
  }

  /** Against a wall: the wheels turned, the robot did not get further. */
  slip(to: Vector3) {
    this.at.copy(to)
  }

  /** What the camera follows: the middle of the wheels at the start, the way ahead there, and how far it has turned. */
  get chassis() {
    return { pivot: this.pivot.clone(), forward: this.forward.clone(), heading: this.heading }
  }

  /** Where the chassis stands compared with the start. */
  place() {
    return this.at.clone()
  }

  /** Every part now, on the chassis (without driving). */
  private poses(): Pose[] {
    return this.parts.map((part, i) => ({ p: this.now(this.bodyOf[i], part.p), q: this.bodies[this.bodyOf[i]].q.clone().multiply(part.q) }))
  }
  /** Every part now, in the world. */
  world(): Pose[] {
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.heading)
    return this.poses().map(({ p, q }) => ({ p: p.sub(this.pivot).applyQuaternion(turn).add(this.pivot).add(this.at), q: turn.clone().multiply(q) }))
  }

  // ── running into things ──
  /** per pair of parts: how they stood to each other when they were last found clear */
  private checked = new Map<number, Pose>()
  /** the two parts that stopped the last move */
  bump: [number, number] | null = null

  private bumps(before: Pose[]): boolean {
    this.bump = null
    const { parts } = this
    const n = parts.length
    const poses = this.poses()
    const moved = this.bodies.map((b, i) => b.p.distanceTo(before[i].p) > 1e-4 || Math.abs(b.q.dot(before[i].q)) < 1 - 1e-9)
    const boxes = poses.map((pose, i) => box(parts[i], pose))
    // on its own axis and round: it takes the same room as before
    const still = parts.map((p, i) => {
      const b = this.bodyOf[i]
      if (!moved[b]) return true
      if (!ROUND.test(p.name)) return false
      const old = before[b]
      const was = p.p.clone().sub(this.bodies[b].c).applyQuaternion(old.q).add(old.p)
      return was.distanceTo(poses[i].p) < 0.02
    })
    const solids: (Solid | undefined)[] = []
    const solid = (i: number): Solid => {
      if (solids[i]) return solids[i]!
      const part = parts[i]
      const pose = poses[i]
      const turn = pose.q.clone().multiply(part.q.clone().invert())
      return (solids[i] = {
        ...pose, tris: part.tris,
        joints: part.joints.map((j) => ({ ...j, p: j.p.clone().sub(part.p).applyQuaternion(turn).add(pose.p), n: j.n.clone().applyQuaternion(turn), u: j.u.clone().applyQuaternion(turn) })),
      })
    }
    for (let i = 0; i < n; i++) {
      if (still[i] || parts[i].soft) continue
      const a = boxes[i]
      if (a[1] < FLOOR && a[1] < box(parts[i], parts[i])[1] - 0.5) {
        this.bump = [i, i]
        return true
      }
      for (let j = 0; j < n; j++) {
        if (this.bodyOf[i] === this.bodyOf[j] || (!still[j] && j < i) || parts[j].soft) continue
        const b = boxes[j]
        if (a[0] > b[3] - 0.7 || b[0] > a[3] - 0.7 || a[1] > b[4] - 0.7 || b[1] > a[4] - 0.7 || a[2] > b[5] - 0.7 || b[2] > a[5] - 0.7) continue
        if (parts[i].c === 'gear' && parts[j].c === 'gear') continue
        const key = Math.min(i, j) * n + Math.max(i, j)
        if (this.ignore.has(key) || apart(parts[i], poses[i], parts[j], poses[j])) continue
        if (!this.known.has(key)) {
          this.known.add(key)
          if (overlaps(parts[i], parts[j])) {
            this.ignore.add(key)
            continue
          }
        }
        // hardly moved against each other since they were last clear
        const back = poses[i].q.clone().invert()
        const now: Pose = { p: poses[j].p.clone().sub(poses[i].p).applyQuaternion(back), q: back.multiply(poses[j].q) }
        const last = this.checked.get(key)
        const reach = (Math.max(...parts[i].size) + Math.max(...parts[j].size)) / 2
        if (last && last.p.distanceTo(now.p) + 2 * Math.acos(Math.min(1, Math.abs(last.q.dot(now.q)))) * reach < STEP_MM) continue
        if (overlaps(solid(i), solid(j))) {
          this.bump = [i, j]
          return true
        }
        this.checked.set(key, now)
      }
    }
    return false
  }

  /** For tests: what was found. */
  describe() {
    return { bodies: this.bodies.map((b, i) => `${i === this.base ? 'chassis ' : ''}${b.parts.length}: ${b.parts.slice(0, 6).map((k) => this.parts[k].name).join(', ')}`), hinges: this.hinges.length, meshes: this.meshes.length, drives: this.drives.length, wheels: this.wheels.length }
  }
}

/** Upright box around a turned part. */
function box(part: MotionPart, { p, q }: Pose): number[] {
  const half = [0, 0, 0]
  for (let a = 0; a < 3; a++) {
    const v = new Vector3().setComponent(a, part.size[a] / 2).applyQuaternion(q)
    for (let k = 0; k < 3; k++) half[k] += Math.abs(v.getComponent(k))
  }
  return [p.x - half[0], p.y - half[1], p.z - half[2], p.x + half[0], p.y + half[1], p.z + half[2]]
}

const AX = [0, 1, 2]
/** The boxes of two turned parts do not touch (separating axes). */
function apart(a: MotionPart, pa: Pose, b: MotionPart, pb: Pose): boolean {
  const axes = (q: Quaternion) => AX.map((k) => new Vector3().setComponent(k, 1).applyQuaternion(q))
  const [ua, ub] = [axes(pa.q), axes(pb.q)]
  const d = pb.p.clone().sub(pa.p)
  const split = (n: Vector3) => {
    const len = n.length()
    if (len < 1e-4) return false
    let room = 0
    for (const k of AX) room += (Math.abs(ua[k].dot(n)) * a.size[k] + Math.abs(ub[k].dot(n)) * b.size[k]) / 2
    return Math.abs(d.dot(n)) > room - 0.7 * len
  }
  if (ua.some(split) || ub.some(split)) return true
  return ua.some((x) => ub.some((y) => split(x.clone().cross(y))))
}
