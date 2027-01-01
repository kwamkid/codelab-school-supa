// lib/vex/stats.ts — what a robot can do, worked out from its real parts. Pure maths, no typing in of numbers.
// IQ (with GO parts) and V5: what differs between the two sits in SETS. Plan + sources: project/jobs/plans/vex-robot-stats-game.md
// Units: mm and g for parts, N, m/s, seconds for what comes out.

import { Vector3 } from 'three'
import type { MotionPart, MotionSim } from './motion'
import { jointSegment } from './snap'

export const STATS_VERSION = 2
const G = 9.81

// ── Known numbers ──
/** What a motor gives, N·m standing still. `hold` = how far up its speed it keeps that (V5 motors are held to a wattage by
 *  their own electronics: 11 W / 5.5 W), none = it falls in a straight line to nothing at full speed. */
interface Motor {
  rpm: number
  stall: number
  hold?: number
}
/** IQ Smart Motor (VEX product page) */
const IQ_MOTOR: Motor = { rpm: 120, stall: 0.414 }
/** V5 Smart Motor by its gear cartridge: 2.1 N·m at 36:1 (VEX KB), the others follow from the ratio. */
const V5_MOTORS: [RegExp, Motor][] = [
  [/5\.5W/, { rpm: 200, stall: 0.5, hold: 0.525 }], [/36:1/, { rpm: 100, stall: 2.1, hold: 0.5 }],
  [/6:1/, { rpm: 600, stall: 0.35, hold: 0.5 }], [/./, { rpm: 200, stall: 1.05, hold: 0.5 }],
]
const motorOf = (p: MotionPart) => (p.joints[0]?.f === 'v5' ? V5_MOTORS.find(([re]) => re.test(p.name))![1] : IQ_MOTOR)
/** Lost in every pair of gears / chain or belt. Guess. */
const PASS = { gear: 0.95, chain: 0.93, belt: 0.9 } as const
/** Parts that weigh something else than their plastic, g. `est` = no figure found, worked out from size. */
const WEIGHT: Record<string, { g: number; est?: boolean }> = {
  'iq_228-2560': { g: 75 },
  'iq_228-2540': { g: 322 }, // with battery and radio in it
  'iq_g2-228-6480': { g: 200, est: true },
  'iq_g2-228-7045': { g: 120, est: true },
  'iq_228-2604': { g: 150, est: true },
  'v5_276-4840': { g: 155 },
  'v5_276-4840-v2': { g: 155 },
  'v5_276-4840-v3': { g: 155 },
  'v5_276-4842': { g: 95, est: true },
  'v5_276-4810': { g: 285, est: true },
  'v5_276-4811': { g: 350, est: true },
  'v5_276-4831': { g: 25, est: true },
}
/** Brains whose model already holds the battery. */
const BATTERY_INSIDE = new Set(['iq_228-2540', 'go_269-6685-000'])
/** g/cm³ */
const DENSITY = { plastic: 1.1, rubber: 1.15, steel: 7.85, aluminium: 2.7, acetal: 1.41, electronics: 0.9 }
/** Wh in the pack */
const BATTERY_WH = 14

export type WheelKind = 'tyre' | 'smooth' | 'omni' | 'mecanum'
/** Grip ahead, grip sideways, rolling loss. All guesses until one is pulled with a spring scale at school. */
type Field = Record<WheelKind, { mu: number; side: number; roll: number }>
const IQ_FIELD: Field = {
  tyre: { mu: 0.8, side: 0.6, roll: 0.03 },
  smooth: { mu: 0.4, side: 0.4, roll: 0.02 },
  omni: { mu: 0.7, side: 0.15, roll: 0.035 },
  mecanum: { mu: 0.6, side: 0.4, roll: 0.05 },
}
/** V5 wheels on the foam tiles of the field: same guesses, stickier floor */
const V5_FIELD: Field = {
  tyre: { mu: 1, side: 0.8, roll: 0.03 },
  smooth: { mu: 0.5, side: 0.5, roll: 0.03 },
  omni: { mu: 0.95, side: 0.12, roll: 0.035 },
  mecanum: { mu: 0.7, side: 0.45, roll: 0.05 },
}
/** mm above the floor from which a wheel hangs, and the part of its share it still carries (guess) */
const HANGS = 1.5
const LEANS = 0.2
/** A part that drags over the floor. */
const SKID = 0.3

// ── What comes out ──
export const STAT_KEYS = ['speed', 'accel', 'push', 'side', 'turn', 'balance', 'endurance', 'quality'] as const
export type StatKey = (typeof STAT_KEYS)[number]
const WARNING_KINDS = ['noBrain', 'noBattery', 'noDrive', 'tips', 'drags', 'light', 'rub', 'wobble', 'loose', 'stiff', 'tooFast', 'tooStrong'] as const
export type WarningKind = (typeof WARNING_KINDS)[number]
export interface StatsWarning {
  kind: WarningKind
  /** part numbers to light up (place in the list given) */
  parts: number[]
}
export type StatsSet = 'iq' | 'v5'
export interface StatsFacts {
  /** IQ (and GO) or V5: other motors, floor and full marks */
  set: StatsSet
  /** drive motor: turns per minute, N·m standing still */
  rpm: number
  stall: number
  mass: number
  /** weight of something was estimated */
  massEst: boolean
  size: [number, number, number]
  /** middle of the weight above the floor, mm */
  high: number
  motors: number
  driveMotors: number
  wheels: { kind: WheelKind; mm: number; count: number }[]
  /** turns of the motor for one turn of the wheel (fastest drive) */
  ratio: number
  speed: number
  /** seconds to 90 % of full speed */
  accel: number
  /** N ahead, and what stops it from being more */
  push: number
  pushLimit: 'grip' | 'motor'
  /** N from the side before it slides */
  side: number
  /** degrees per second on the spot */
  turn: number
  /** 0-1: share of the turning force left after dragging the wheels sideways */
  turnSpare: number
  /** degrees it can lean before it falls: ahead/back, sideways */
  tipLong: number
  tipSide: number
  /** minutes of driving */
  minutes: number
}
export interface RobotStats {
  v: number
  facts: StatsFacts
  /** 0-100 */
  scores: Record<StatKey, number>
  warnings: StatsWarning[]
  /** going ahead, before any loss: N at the floor standing still, N the driven wheels can hold, m/s with the wheels free.
   *  Only from a model on the table (race game), not kept with a saved one. */
  drive?: { force: number; grip: number; free: number; hold?: number }
}
export interface StatsPart extends MotionPart {
  id: string
  /** what VEX says it is made of */
  mat?: string[]
}

type Scale = Record<Exclude<StatKey, 'quality'>, readonly [number, number]>
/** Per set: floor, W for the brain and for each motor while driving around (guess), and `scale` = fact that gives 0 and fact that gives 100 points. */
export const SETS: Record<StatsSet, { field: Field; watts: { brain: number; motor: number }; scale: Scale }> = {
  iq: { field: IQ_FIELD, watts: { brain: 2.5, motor: 1.5 }, scale: { speed: [0, 0.9], accel: [0.6, 0.05], push: [0, 12], side: [0, 12], turn: [0, 300], balance: [5, 55], endurance: [0, 150] } },
  v5: { field: V5_FIELD, watts: { brain: 3, motor: 4 }, scale: { speed: [0, 2], accel: [1.2, 0.1], push: [0, 60], side: [0, 60], turn: [0, 600], balance: [5, 55], endurance: [0, 60] } },
}
/** Points off the build quality, for each part (at most `max`). */
const COST: Partial<Record<WarningKind, { each: number; max: number }>> = {
  noBrain: { each: 25, max: 25 }, noBattery: { each: 15, max: 15 }, noDrive: { each: 30, max: 30 }, tips: { each: 40, max: 40 }, drags: { each: 10, max: 20 },
  light: { each: 6, max: 12 }, rub: { each: 5, max: 25 }, wobble: { each: 5, max: 20 }, loose: { each: 5, max: 20 },
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const points = (v: number, [zero, full]: readonly [number, number]) => Math.round(clamp((v - zero) / (full - zero), 0, 1) * 100)
const deg = (rad: number) => (rad * 180) / Math.PI

// ── Mass ──
interface Solid {
  /** cm³ */
  volume: number
  /** middle, part space */
  c: Vector3
}
const solids = new WeakMap<Float32Array, Solid>()
function solidOf(t: Float32Array, size: number[]): Solid {
  const known = solids.get(t)
  if (known) return known
  let v = 0
  const c = new Vector3()
  for (let i = 0; i + 8 < t.length; i += 9) {
    const d = t[i] * (t[i + 4] * t[i + 8] - t[i + 5] * t[i + 7]) - t[i + 1] * (t[i + 3] * t[i + 8] - t[i + 5] * t[i + 6]) + t[i + 2] * (t[i + 3] * t[i + 7] - t[i + 4] * t[i + 6])
    v += d
    c.x += d * (t[i] + t[i + 3] + t[i + 6])
    c.y += d * (t[i + 1] + t[i + 4] + t[i + 7])
    c.z += d * (t[i + 2] + t[i + 5] + t[i + 8])
  }
  const box = size[0] * size[1] * size[2]
  const mm3 = Math.abs(v) / 6
  // an imported skin can have holes: then the sum means nothing
  const whole = mm3 > box * 0.01 && mm3 <= box
  const out = { volume: (whole ? mm3 : box * 0.3) / 1000, c: whole ? c.divideScalar(4 * v) : new Vector3() }
  solids.set(t, out)
  return out
}

function massOf(p: StatsPart): { g: number; c: Vector3; est: boolean } {
  const s = solidOf(p.tris, p.size)
  const known = WEIGHT[p.id]
  const made = p.mat?.length === 1 ? p.mat[0] : ''
  const v5 = p.id.startsWith('v5_')
  const stuff = p.c === 'electronics' ? 'electronics'
    : /Tire|Track Belt|Rubber|Flex Wheel/.test(p.name) || /Neoprene|Silicone/.test(made) ? 'rubber'
      : v5 && (/Steel/.test(p.name + made) || p.c === 'screw' && !made) ? 'steel'
      : v5 && (/Alumin/.test(p.name + made) || p.c === 'structure' || p.c === 'gusset' && !made) ? 'aluminium'
      : /Acetal/.test(made) ? 'acetal'
      : !made && p.c === 'shaft' && /Shaft\b/.test(p.name) && !/Plastic|Collar|Bushing/.test(p.name) ? 'steel' : 'plastic'
  return { g: known?.g ?? s.volume * DENSITY[stuff], c: s.c.clone().applyQuaternion(p.q).add(p.p), est: !!known?.est || (!known && p.c === 'electronics') }
}

export const wheelKind = (name: string): WheelKind => (/mecanum/i.test(name) ? 'mecanum' : /omni/i.test(name) ? 'omni' : /Smooth|Low-Friction|Hub/.test(name) ? 'smooth' : 'tyre')

// ── Load on what stands on the floor ──
interface Foot {
  x: number
  z: number
}
/** Share of the weight on each foot: the flattest spread that keeps the robot level (feet that would pull are left out). */
function loads(feet: Foot[], x: number, z: number): number[] {
  let use = feet.map((_, i) => i)
  const out = feet.map(() => 0)
  while (use.length) {
    const n = use.length
    const mx = use.reduce((s, i) => s + feet[i].x, 0) / n
    const mz = use.reduce((s, i) => s + feet[i].z, 0) / n
    let [xx, zz, xz] = [1e-3, 1e-3, 0]
    for (const i of use) {
      const [a, b] = [feet[i].x - mx, feet[i].z - mz]
      xx += a * a; zz += b * b; xz += a * b
    }
    const det = xx * zz - xz * xz
    const [dx, dz] = [x - mx, z - mz]
    const [a, b] = [(dx * zz - dz * xz) / det, (dz * xx - dx * xz) / det]
    const share = use.map((i) => 1 / n + a * (feet[i].x - mx) + b * (feet[i].z - mz))
    const worst = share.indexOf(Math.min(...share))
    if (share[worst] >= -1e-6 || n === 1) {
      use.forEach((i, k) => { out[i] = Math.max(0, share[k]) })
      break
    }
    use = use.filter((_, k) => k !== worst)
  }
  const sum = out.reduce((s, v) => s + v, 0) || 1
  return out.map((v) => v / sum)
}

/** Corners of the ground the robot stands on. */
function hull(feet: Foot[]): Foot[] {
  const p = [...feet].sort((a, b) => a.x - b.x || a.z - b.z)
  if (p.length < 3) return p
  const turn = (o: Foot, a: Foot, b: Foot) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x)
  const half = (list: Foot[]) => {
    const h: Foot[] = []
    for (const q of list) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop()
      h.push(q)
    }
    return h.slice(0, -1)
  }
  return [...half(p), ...half([...p].reverse())]
}

/** How far (mm) from a point inside to the rim in one direction; 0 or less = the point is outside. */
function room(rim: Foot[], x: number, z: number, dx: number, dz: number): number {
  let far = -Infinity
  let near = Infinity
  for (let i = 0; i < rim.length; i++) {
    const [a, b] = [rim[i], rim[(i + 1) % rim.length]]
    const [ex, ez] = [b.x - a.x, b.z - a.z]
    const det = dx * ez - dz * ex
    if (Math.abs(det) < 1e-9) continue
    const t = ((a.x - x) * ez - (a.z - z) * ex) / det
    const u = ((a.x - x) * dz - (a.z - z) * dx) / det
    if (u < -1e-6 || u > 1 + 1e-6) continue
    far = Math.max(far, t)
    near = Math.min(near, t)
  }
  return far > 0 && near <= 0 ? far : 0
}

// ── Axles ──
const LOOSE_PART = /Spacer|Washer|Collar|Bushing/ // may touch both sides
const SPACE = 1.2 // mm: closer than this without a spacer = they touch as soon as the axle shifts
const NEAR_AXLE = 7 // mm around the axle that can rub

/** Rubbing, one-sided and loose axles. Only axles that turn a wheel, gear or pulley count. */
function axles(parts: StatsPart[], sim: MotionSim): StatsWarning[] {
  const rub = new Set<number>()
  const wobble = new Set<number>()
  const loose = new Set<number>()
  const v = new Vector3()
  parts.forEach((shaft, s) => {
    const bar = shaft.joints.find((j) => j.k === 3)
    if (shaft.c !== 'shaft' || !bar || !/Shaft\b/.test(shaft.name) || LOOSE_PART.test(shaft.name)) return
    const ends = jointSegment(bar)
    const n = ends[1].clone().sub(ends[0])
    const long = n.length()
    n.normalize()
    const on = parts.flatMap((p, i) => {
      if (i === s || p.p.distanceTo(shaft.p) > long + Math.max(...p.size)) return []
      const sits = p.joints.some((j) => (j.k === 0 || j.k === 1 || j.k === 4 || j.k === 5) && Math.abs(j.n.dot(n)) > 0.999 && (() => {
        const t = v.copy(j.p).sub(ends[0]).dot(n)
        return t > -4 && t < long + 4 && v.addScaledVector(n, -t).length() < 0.8
      })())
      if (!sits) return []
      let [lo, hi] = [Infinity, -Infinity]
      for (let k = 0; k < p.tris.length; k += 3) {
        v.fromArray(p.tris, k).applyQuaternion(p.q).add(p.p).sub(ends[0])
        const t = v.dot(n)
        if (v.addScaledVector(n, -t).lengthSq() > NEAR_AXLE * NEAR_AXLE) continue
        if (t < lo) lo = t
        if (t > hi) hi = t
      }
      return lo < hi && hi > 0 && lo < long ? [{ i, lo, hi, turns: sim.together(i, s), free: LOOSE_PART.test(p.name) }] : []
    }).sort((a, b) => a.lo + a.hi - b.lo - b.hi)
    const wheels = on.filter((x) => x.turns && !x.free && /^(wheel|gear|pulley|own)$/.test(parts[x.i].c))
    const frame = on.filter((x) => !x.turns && !x.free)
    if (!wheels.length || !frame.length) return
    on.forEach((a, k) => {
      const b = on[k + 1]
      if (!b || a.free || b.free || a.turns === b.turns) return
      const gap = b.lo - a.hi
      if (gap < SPACE && gap > -3) rub.add(a.turns ? a.i : b.i)
    })
    const [from, to] = [Math.min(...frame.map((x) => x.lo)), Math.max(...frame.map((x) => x.hi))]
    for (const w of wheels) {
      const mid = (w.lo + w.hi) / 2
      const over = Math.max(from - mid, mid - to)
      if (over > to - from) wobble.add(s)
    }
    if (!/Capped|Snap/.test(shaft.name) && !on.some((x) => /Collar/.test(parts[x.i].name))) loose.add(s)
  })
  return ([['rub', rub], ['wobble', wobble], ['loose', loose]] as const).flatMap(([kind, set]) => (set.size ? [{ kind, parts: Array.from(set) }] : []))
}

// ── All together ──
export function robotStats(parts: StatsPart[], sim: MotionSim): RobotStats {
  const warnings: StatsWarning[] = []
  const warn = (kind: WarningKind, which: number[] = []) => warnings.push({ kind, parts: which })

  const set: StatsSet = parts.some((p) => p.id.startsWith('v5_')) ? 'v5' : 'iq'
  const { field, watts, scale } = SETS[set]

  // Weight
  const com = new Vector3()
  let mass = 0
  let massEst = false
  for (const p of parts) {
    const m = massOf(p)
    mass += m.g
    massEst ||= m.est
    com.addScaledVector(m.c, m.g)
  }
  com.divideScalar(mass || 1)
  const W = (mass / 1000) * G

  // Floor: the wheels, and any other part that reaches it
  const wheels = sim.wheelFacts()
  const v = new Vector3()
  const low = [Infinity, Infinity, Infinity]
  const top = [-Infinity, -Infinity, -Infinity]
  const lowest = parts.map((p) => {
    const at = new Vector3(0, Infinity, 0)
    for (let k = 0; k < p.tris.length; k += 3) {
      v.fromArray(p.tris, k).applyQuaternion(p.q).add(p.p)
      if (v.y < at.y) at.copy(v)
      v.toArray().forEach((x, a) => { low[a] = Math.min(low[a], x); top[a] = Math.max(top[a], x) })
    }
    return at
  })
  const floor = wheels.length ? Math.min(...wheels.map((w) => w.p.y - w.r)) : low[1]
  const rolls = (i: number) => wheels.some((w) => sim.together(w.part, i))
  const skids = parts.flatMap((_, i) => (lowest[i].y < floor + 1 && !rolls(i) ? [i] : []))
  const feet: Foot[] = [...wheels.map((w) => ({ x: w.p.x, z: w.p.z })), ...skids.map((i) => ({ x: lowest[i].x, z: lowest[i].z }))]
  const share = loads(feet, com.x, com.z)
  // a wheel a little above the floor (dropped middle wheels) only carries when the robot leans on it
  const hangs = wheels.map((w) => w.p.y - w.r > floor + HANGS)
  const stands = share.reduce((s, x, i) => s + (hangs[i] ? 0 : x), 0)
  const load = share.map((x, i) => (stands > 0.05 && hangs.includes(true) ? (hangs[i] ? x * LEANS : x * ((1 - LEANS * (1 - stands)) / stands)) : x) * W)
  const dragged = load.slice(wheels.length).reduce((s, n) => s + n, 0)
  const { forward, pivot } = sim.chassis
  const across = new Vector3(0, 1, 0).cross(forward)

  // Drive: every group of motors that turn together
  const ground = wheels.map((w) => field[wheelKind(parts[w.part].name)])
  const roll = wheels.map((w) => new Vector3(0, 1, 0).cross(w.n).setY(0).normalize())
  const loss = ground.reduce((s, g, i) => s + g.roll * load[i], 0) + SKID * dragged
  /** Motor groups for one way of going: `reach(i)` = how much of wheel i's roll goes that way (1 = all; mm for turning). */
  const pulls = (reach: (i: number) => number) => sim.driveGroups.flatMap((g) => {
    const mine = g.wheels.map((x) => ({ ...x, way: Math.abs(reach(x.wheel)) })).filter((x) => x.way > 0.2)
    if (!mine.length) return []
    const first = mine.reduce((a, b) => (b.way > a.way ? b : a))
    const r = wheels[first.wheel].r / 1000
    const motors = g.motors.map((m) => motorOf(parts[m]))
    const slow = motors.reduce((a, b) => (b.rpm < a.rpm ? b : a)) // it holds the others back
    const free = (slow.rpm / 60) * 2 * Math.PI
    const eff = first.train.reduce((e, s) => e * PASS[s.kind], 1)
    return [{
      stall: ((motors.reduce((s, m) => s + m.stall, 0) * first.ratio * eff) / r) * first.way,
      grip: mine.reduce((s, x) => s + ground[x.wheel].mu * load[x.wheel] * x.way, 0),
      top: ((free / first.ratio) * r) / first.way,
      hold: slow.hold,
    }]
  })
  /** share of the standing force that is left at a share of full speed */
  const left = (k: number, hold?: number) => (hold && k <= 1 ? Math.min(1, hold / (k || 1e-9)) : 1 - k)
  const forceAt = (list: ReturnType<typeof pulls>, speed: number) => list.reduce((s, g) => s + clamp(g.stall * left(speed / g.top, g.hold), -g.grip, g.grip), 0)
  const topOf = (list: ReturnType<typeof pulls>, against: number) => {
    let [lo, hi] = [0, Math.max(0, ...list.map((g) => g.top))]
    if (forceAt(list, 0) <= against) return 0
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2
      if (forceAt(list, mid) > against) lo = mid
      else hi = mid
    }
    return lo
  }

  const ahead = pulls((i) => roll[i].dot(forward))
  const speed = topOf(ahead, loss)
  const push = Math.max(0, forceAt(ahead, 0) - loss)
  let accel = 0
  if (speed) for (let u = 0; u < speed * 0.9 && accel < 20; accel += 0.01) u += ((forceAt(ahead, u) - loss) / (mass / 1000)) * 0.01

  // On the spot: wheels far from the middle are dragged sideways
  const up = new Vector3(0, 1, 0)
  const arm = wheels.map((w) => w.p.clone().sub(pivot).setY(0))
  const spin = pulls((i) => up.clone().cross(arm[i]).dot(roll[i])).map((g) => ({ ...g, stall: g.stall / 1000, grip: g.grip / 1000, top: g.top * 1000 }))
  // it turns about the spot where the least is dragged: one of the axles
  const scrub = (about: number) => wheels.reduce((s, _, i) => s + (Math.abs(arm[i].dot(roll[i]) - about * forward.dot(roll[i])) / 1000) * ground[i].side * load[i], 0)
  const dragging = Math.min(...arm.map((a) => scrub(a.dot(forward)))) + (loss * Math.max(0, ...arm.map((a) => a.length()))) / 1000
  const turn = deg(topOf(spin, dragging))
  /** share of the turning force that is left after the dragging */
  const spare = clamp(1 - dragging / (forceAt(spin, 0) || Infinity), 0, 1)

  const side = wheels.reduce((s, _, i) => s + load[i] * (ground[i].side * Math.abs(roll[i].dot(forward)) + ground[i].mu * Math.abs(roll[i].dot(across))), 0) + SKID * dragged

  // Leaning over
  const rim = hull(feet)
  const high = Math.max(1, com.y - floor)
  const lean = (d: Vector3) => (rim.length < 3 ? 0 : deg(Math.atan(Math.min(room(rim, com.x, com.z, d.x, d.z), room(rim, com.x, com.z, -d.x, -d.z)) / high)))
  const [tipLong, tipSide] = [lean(forward), lean(across)]

  // Battery
  const driveMotors = sim.driveGroups.reduce((s, g) => s + g.motors.length, 0)
  const minutes = driveMotors ? (BATTERY_WH / (watts.brain + watts.motor * driveMotors + loss * speed * 2)) * 60 : 0

  // What is wrong
  const find = (re: RegExp) => parts.flatMap((p, i) => (p.c === 'electronics' && re.test(p.name) ? [i] : []))
  const brains = find(/Brain/)
  if (!brains.length) warn('noBrain')
  else if (!find(/Battery/).length && !brains.some((i) => BATTERY_INSIDE.has(parts[i].id))) warn('noBattery', brains)
  if (!ahead.length) warn('noDrive', find(/Motor/))
  if (wheels.length && Math.min(tipLong, tipSide) < 3) warn('tips')
  if (wheels.length && skids.length && dragged > W * 0.03) warn('drags', skids.filter((_, k) => load[wheels.length + k] > W * 0.01))
  if (tipLong && tipSide) {
    const light = wheels.flatMap((w, i) => (w.group >= 0 && load[i] < (W / wheels.length) * 0.25 ? [w.part] : []))
    if (light.length) warn('light', light)
  }
  warnings.push(...axles(parts, sim))
  const [stall, grip] = [ahead.reduce((s, g) => s + g.stall, 0), ahead.reduce((s, g) => s + g.grip, 0)]
  if (spin.length && spare < 0.3) warn('stiff', wheels.flatMap((w) => (w.group < 0 ? [w.part] : [])))
  if (ahead.length && stall < grip * 0.4) warn('tooFast')
  if (ahead.length && stall > grip * 2.5) warn('tooStrong')

  const kinds = new Map<string, StatsFacts['wheels'][number]>()
  wheels.forEach((w) => {
    const kind = wheelKind(parts[w.part].name)
    const mm = Math.round(w.r * 2)
    const known = kinds.get(`${kind}${mm}`)
    if (known) known.count++
    else kinds.set(`${kind}${mm}`, { kind, mm, count: 1 })
  })
  const driver = sim.driveGroups[0] ? motorOf(parts[sim.driveGroups[0].motors[0]]) : set === 'v5' ? V5_MOTORS[3][1] : IQ_MOTOR
  const facts: StatsFacts = {
    set, rpm: driver.rpm, stall: driver.stall,
    mass: Math.round(mass), massEst, size: [top[0] - low[0], top[1] - low[1], top[2] - low[2]].map((x) => (Number.isFinite(x) ? Math.round(x) : 0)) as [number, number, number], high: Math.round(high),
    motors: find(/Motor/).length, driveMotors, wheels: Array.from(kinds.values()), ratio: sim.driveInfo?.ratio ?? 1,
    speed, accel, push, pushLimit: ahead.some((g) => g.stall > g.grip) ? 'grip' : 'motor', side, turn, turnSpare: spare, tipLong, tipSide, minutes: Math.round(minutes),
  }
  const lost = warnings.reduce((s, w) => s + Math.min(COST[w.kind]?.max ?? 0, (COST[w.kind]?.each ?? 0) * Math.max(1, w.parts.length)), 0)
  return {
    v: STATS_VERSION, facts, warnings,
    drive: ahead.length ? { force: stall, grip, free: Math.max(...ahead.map((g) => g.top)), hold: ahead[0].hold } : undefined,
    scores: {
      speed: points(speed, scale.speed), accel: speed ? points(accel, scale.accel) : 0, push: points(push, scale.push), side: points(side, scale.side), turn: Math.round(points(turn, scale.turn) * Math.min(1, spare * 2)),
      balance: points(Math.min(tipLong, tipSide), scale.balance), endurance: points(minutes, scale.endurance), quality: Math.max(0, 100 - lost),
    },
  }
}

/** Stats sent by a browser → numbers only, or null. Shown and kept, never trusted: a game works them out again. */
export function cleanStats(raw: any): RobotStats | null {
  if (raw?.v !== STATS_VERSION || !raw.facts || !raw.scores) return null
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 1000) / 1000 : 0)
  const f = raw.facts
  const wheels = (Array.isArray(f.wheels) ? f.wheels : []).slice(0, 12).flatMap((w: any) => (typeof w?.kind === 'string' && w.kind in IQ_FIELD ? [{ kind: w.kind as WheelKind, mm: num(w.mm), count: num(w.count) }] : []))
  const warnings = (Array.isArray(raw.warnings) ? raw.warnings : []).slice(0, 20).flatMap((w: any) => (WARNING_KINDS.includes(w?.kind) ? [{ kind: w.kind as WarningKind, parts: (Array.isArray(w.parts) ? w.parts : []).slice(0, 100).map(num) }] : []))
  return {
    v: STATS_VERSION, warnings,
    facts: {
      set: f.set === 'v5' ? 'v5' : 'iq', rpm: num(f.rpm), stall: num(f.stall),
      mass: num(f.mass), massEst: !!f.massEst, size: [num(f.size?.[0]), num(f.size?.[1]), num(f.size?.[2])], high: num(f.high), motors: num(f.motors), driveMotors: num(f.driveMotors), wheels, ratio: num(f.ratio),
      speed: num(f.speed), accel: num(f.accel), push: num(f.push), pushLimit: f.pushLimit === 'motor' ? 'motor' : 'grip', side: num(f.side), turn: num(f.turn), turnSpare: num(f.turnSpare), tipLong: num(f.tipLong), tipSide: num(f.tipSide), minutes: num(f.minutes),
    },
    scores: Object.fromEntries(STAT_KEYS.map((k) => [k, clamp(num(raw.scores[k]), 0, 100)])) as Record<StatKey, number>,
  }
}
