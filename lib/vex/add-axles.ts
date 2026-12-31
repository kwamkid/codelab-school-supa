// lib/vex/add-axles.ts — puts in the axles a CAD model left out. Pure: gets library models through `load`.
// Many robots on the web are drawn with wheels and gears hanging in the air: nothing turns them in Preview. For every line that
// wheels, gears and motor sockets lie on: one square shaft from the motor (or the frame) through all of them to the frame on the
// other side, a square insert in every wide bore, a collar at the free ends. What an axle takes the place of (nuts of a screw
// used as an axle, a shaft that is too short) goes out.

import { Matrix4, Quaternion, Vector3 } from 'three'
import { overlaps } from './collide'
import { teethOf, wheelAxis } from './loops'
import type { PartSystem, PlacedPart } from './parts'
import { baseOf, modsId, noMods } from './shape-mods'
import { kindOf, MODULE } from './motion'
import { isJoined, moveJoint, type Joint } from './snap'

export interface AxleModel {
  /** part space */
  joints: Joint[]
  size: number[]
  tris: Float32Array
}
export interface AxleItem {
  id: string
  name: string
  /** catalogue category */
  c: string
  p: Vector3
  q: Quaternion
  model: AxleModel
}
export interface AxleResult {
  items: AxleItem[]
  /** shafts put in, or made longer */
  shafts: number
  /** inserts, adapters and collars put in */
  small: number
  /** wheels and gears that still turn freely, by name */
  loose: string[]
}

interface Kit {
  /** shaft that reaches at least this far, mm: id, name and real length */
  shaft: (length: number) => { id: string; name: string; length: number } | null
  collar: string
  /** square insert pushed in from a side / filling the whole bore */
  insert?: string
  filler?: string
  /** round ones that let the wheel spin on a screw → the square one of the same shape */
  square?: Record<string, string>
  /** the hole of a motor the shaft goes in */
  socket: (j: Joint) => boolean
  /** how deep it goes in, mm */
  deep: number
}
const SHAFT_V5 = { id: 'v5_276-1149', length: 101.6, max: 304.8 }
const IQ_SHAFTS: [number, string][] = [
  [23.6, '117'], [36.3, '119'], [49, '120'], [61.7, '121'], [74.4, '122'], [87.1, '123'], [99.8, '124'], [112.5, '260'], [125.2, '261'], [137.9, '262'],
  [150.6, '263'], [176, '264'], [201.4, '265'], [226.8, '266'], [252.2, '267'], [277.6, '268'], [303, '269'],
]
const iqKit: Kit = {
  shaft: (length) => {
    const row = IQ_SHAFTS.find(([l]) => l >= length - 0.3)
    return row ? { id: `iq_228-2500-${row[1]}`, name: 'Pitch Shaft', length: row[0] } : null
  },
  collar: 'iq_228-2500-143',
  socket: (j) => j.k === 1,
  deep: 6,
}
const KITS: Record<PartSystem, Kit> = {
  iq: iqKit,
  go: iqKit,
  v5: {
    shaft: (want) => {
      const length = Math.ceil(want * 2) / 2
      if (length > SHAFT_V5.max) return null
      const m = noMods()
      if (length < SHAFT_V5.length - 0.5) m.cut = { 1: [0, length] }
      else if (length > SHAFT_V5.length) m.scale = [1, length / SHAFT_V5.length, 1]
      return { id: modsId(SHAFT_V5.id, m), name: 'Standard Shaft', length }
    },
    collar: 'v5_276-2010',
    insert: 'v5_276-3881',
    filler: 'v5_276-8235',
    square: { 'v5_276-8034': 'v5_276-8235', 'v5_276-3881-v2': 'v5_276-3881' },
    socket: (j) => j.k === 0 && Math.abs(j.r - 2.16) < 0.02 && j.l > 4 && j.l < 6,
    deep: 5,
  },
}

/** mm: parts this far off one line were meant to be on it */
const SAME_LINE = 1.2
/** mm: a hole this close is where the axle was meant to go */
const NEAR_HOLE = 3
/** mm without any wheel or gear: two axles, not one */
const GAP = 70
/** mm from the last wheel to the frame that can still hold the axle */
const REACH = 60
const HALF = 1.59
const ROTOR = /Wheel(?! Hub)|\d+\s?T\b|Tooth|Pulley/
const NOT_ROTOR = /Rack|Worm|Differential|Guard|Retainer|Bearing|Hub Adapter/
const FRAME = /^(structure|beam|plate|gusset|corner|own|other)$/

const world = (i: AxleItem): Joint[] => i.model.joints.map((j) => moveJoint(j, i.p, i.q))
const solid = (i: AxleItem) => ({ p: i.p, q: i.q, joints: world(i), tris: i.model.tris })

interface Spot {
  item: AxleItem
  /** middle along the line and half its thickness */
  t: number
  half: number
  /** motor: way the shaft comes out */
  out?: 1 | -1
  kind: 'rotor' | 'motor' | 'shaft'
}
interface Line {
  p: Vector3
  n: Vector3
  spots: Spot[]
}

const offLine = (p: Vector3, l: { p: Vector3; n: Vector3 }) => {
  const d = p.clone().sub(l.p)
  const t = d.dot(l.n)
  return { t, side: d.addScaledVector(l.n, -t) }
}
const thickness = (i: AxleItem, n: Vector3) => {
  const v = n.clone().applyQuaternion(i.q.clone().invert())
  return (Math.abs(v.x) * i.model.size[0] + Math.abs(v.y) * i.model.size[1] + Math.abs(v.z) * i.model.size[2]) / 2
}

export async function addAxles(given: AxleItem[], system: PartSystem, load: (id: string) => Promise<AxleModel>): Promise<AxleResult> {
  const kit = KITS[system]
  let items = given.map((i) => ({ ...i, c: i.c === 'own' && kindOf(i.name, i.c) === 'wheel' ? 'wheel' : i.c, p: i.p.clone(), q: i.q.clone() }))
  let shafts = 0
  let small = 0
  const loose: string[] = []
  const drop = new Set<AxleItem>()
  const make = async (id: string, name: string, c: string): Promise<AxleItem> => ({ id, name, c, p: new Vector3(), q: new Quaternion(), model: await load(id) })

  // ── lines ──
  const lines: Line[] = []
  const put = (p: Vector3, n: Vector3, spot: Omit<Spot, 't' | 'out'>, out = false) => {
    for (const l of lines) {
      if (Math.abs(l.n.dot(n)) < 0.998) continue
      const { t, side } = offLine(p, l)
      if (side.length() > SAME_LINE) continue
      l.spots.push({ ...spot, t, ...(out && { out: l.n.dot(n) > 0 ? 1 : -1 }) })
      return
    }
    lines.push({ p: p.clone(), n: n.clone().normalize(), spots: [{ ...spot, t: 0, ...(out && { out: 1 }) }] })
  }
  // motors first: the socket is the one thing on a line that cannot be moved
  for (const item of items) if (item.c === 'electronics' && /Motor/.test(item.name)) {
    const j = world(item).find((x) => kit.socket(x))
    if (j) put(j.p, j.n, { item, half: 0, kind: 'motor' }, true)
  }
  for (const item of items) if ((item.c === 'wheel' || item.c === 'gear') && ROTOR.test(item.name) && !NOT_ROTOR.test(item.name)) {
    const a = wheelAxis(item.p, world(item))
    if (a) put(a.p, a.n, { item, half: Math.min(thickness(item, a.n), 13), kind: 'rotor' })
  }
  for (const item of items) for (const j of world(item)) if (j.k === 3 && Math.abs(j.r - HALF) < 0.1) put(j.p, j.n, { item, half: j.l / 2, kind: 'shaft' })

  /** How far a motor has to move so that the one gear on it meshes with its neighbour; null = fine as it is, or held by screws. */
  const nearMesh = (motor: Spot, rotors: Spot[], n: Vector3): Vector3 | null => {
    const pegged = world(motor.item).some((j) => items.some((o) => o.model.joints.some((x) => x.k === 2) && world(o).some((x) => x.k === 2 && isJoined(x, j))))
    if (pegged) return null
    const gears = (list: AxleItem[]) => list.filter((i) => i.c === 'gear' && /Gear/.test(i.name) && teethOf(i.name))
    const mine = gears(rotors.map((s) => s.item))
    const pairs = mine.flatMap((a) => gears(items).filter((b) => !mine.includes(b)).flatMap((b) => {
      const [x, y] = [wheelAxis(a.p, world(a)), wheelAxis(b.p, world(b))]
      if (!x || !y || Math.abs(x.n.dot(y.n)) < 0.998) return []
      const d = y.p.clone().sub(x.p)
      const side = d.dot(n)
      d.addScaledVector(n, -side)
      const gap = d.length() - ((teethOf(a.name) + teethOf(b.name)) / 2) * MODULE
      return Math.abs(gap) < NEAR_HOLE && Math.abs(side) < 9 ? [d.normalize().multiplyScalar(gap)] : []
    }))
    return pairs.length === 1 && pairs[0].length() > 0.2 ? pairs[0] : null
  }
  // Wheels are held by the frame, so they go first; a motor nobody screwed on can still move to where its gear meets theirs
  const byMotor = (l: Line) => Number(l.spots.some((s) => s.kind === 'motor'))
  for (const line of lines.sort((a, b) => byMotor(a) - byMotor(b))) {
    // ── one axle at a time ──
    const spots = line.spots.sort((a, b) => a.t - a.half - (b.t - b.half))
    const runs: Spot[][] = []
    let end = -Infinity
    for (const s of spots) {
      const run = runs.at(-1)
      const last = run?.filter((x) => x.kind === 'motor').at(-1)
      if (!run || s.t - s.half - end > GAP || (last && last.out === -1) || (s.out === 1 && run.some((x) => x.kind === 'rotor' || x.kind === 'motor'))) runs.push([s])
      else run.push(s)
      end = Math.max(runs.at(-1)!.length > 1 ? end : -Infinity, s.t + s.half)
    }
    for (const run of runs) {
      const rotors = run.filter((s) => s.kind === 'rotor')
      if (!rotors.length) continue
      const motor = run.find((s) => s.kind === 'motor')
      const old = run.filter((s) => s.kind === 'shaft')
      const mine = new Set(run.map((s) => s.item))
      const n = line.n
      const low = Math.min(...rotors.map((s) => s.t - s.half))
      const high = Math.max(...rotors.map((s) => s.t + s.half))

      /** holes of the frame along this line, by how far off it they are */
      const holesAt = (at: { p: Vector3; n: Vector3 }, within: number) =>
        items.flatMap((item) => (mine.has(item) || drop.has(item) || item.c === 'electronics' || item.c === 'wheel' || item.c === 'gear' || !(FRAME.test(item.c) || /Bearing/.test(item.name)) ? [] : world(item).flatMap((j) => {
          if ((j.k !== 0 && j.k !== 1 && j.k !== 4) || j.r < HALF || Math.abs(j.n.dot(n)) < 0.998) return []
          const { t, side } = offLine(j.p, at)
          return side.length() < within && t > low - REACH && t < high + REACH ? [{ t, side, off: side.length() }] : []
        })))

      // The line everything has to be on: that of the motor, else that of the holes in the frame
      const axis = { p: line.p.clone(), n }
      if (motor) {
        const shift = nearMesh(motor, rotors, n)
        if (shift) motor.item.p.add(shift)
        axis.p.copy(world(motor.item).find((x) => kit.socket(x))!.p)
      }
      else {
        const middle = rotors.reduce((v, s) => v.add(wheelAxis(s.item.p, world(s.item))!.p.addScaledVector(n, -s.t)), new Vector3()).divideScalar(rotors.length)
        axis.p.copy(middle)
        const near = holesAt(axis, NEAR_HOLE).sort((a, b) => a.off - b.off)[0]
        if (near) axis.p.add(near.side)
      }
      const at0 = offLine(axis.p, line).t
      axis.p.addScaledVector(n, -at0) // same zero as the spots
      // everything threaded on the old line comes along
      const thread = items.filter((i) => !drop.has(i) && !mine.has(i) && /shaft/.test(i.c) && !/Bearing/.test(i.name) && world(i).some((j) => {
        const { t, side } = offLine(j.p, axis)
        return j.k !== 3 && Math.abs(j.n.dot(n)) > 0.998 && side.length() < NEAR_HOLE && t > low - 25 && t < high + 25
      }) && offLine(i.p, axis).side.length() < NEAR_HOLE + 0.5)
      for (const i of [...rotors.map((s) => s.item), ...thread]) {
        const middle = i.c === 'wheel' || i.c === 'gear' ? wheelAxis(i.p, world(i))!.p : (world(i).find((j) => j.k !== 6) ?? { p: i.p }).p
        i.p.add(offLine(middle, axis).side.negate())
        // a hair askew: bore exactly along the line
        const bore = (i.c === 'wheel' || i.c === 'gear' ? wheelAxis(i.p, world(i))!.n : n).clone()
        if (bore.dot(n) < 0) bore.negate()
        if (bore.dot(n) < 1 - 1e-9) i.q.premultiply(new Quaternion().setFromUnitVectors(bore, n))
      }

      // ── how far the axle reaches ──
      let [from, to] = [low - 1, high + 1]
      for (const s of old) [from, to] = [Math.min(from, s.t - s.half), Math.max(to, s.t + s.half)]
      if (motor?.out === 1) from = motor.t - kit.deep
      else if (motor) to = motor.t + kit.deep
      const holes = holesAt(axis, 0.35).map((h) => h.t)
      const collars: number[] = []
      for (const way of [-1, 1] as const) {
        if (motor && motor.out === -way) continue
        const edge = way === 1 ? high : low
        const beyond = holes.filter((t) => (t - edge) * way > -0.5).sort((a, b) => (a - b) * way)
        if (!beyond.length) continue
        // the plate, and the bearing that lies on it
        let last = beyond[0]
        for (const t of beyond) if (Math.abs(t - last) < 8) last = t
        if (way === 1) to = Math.max(to, last + 1)
        else from = Math.min(from, last - 1)
        collars.push(last * way)
      }

      // screws and nuts that stood in for an axle
      for (const i of items) {
        if (mine.has(i) || i.c !== 'screw' && !/\bNut\b|Screw/.test(i.name) || /Retainer|Bearing/.test(i.name)) continue
        if (world(i).some((j) => {
          const { t, side } = offLine(j.p, axis)
          return Math.abs(j.n.dot(n)) > 0.99 && side.length() < 1.5 && t > from - 6 && t < to + 6
        })) drop.add(i)
      }
      const here = () => items.filter((i) => !drop.has(i))
      const free = (i: AxleItem, but: Set<AxleItem>) => {
        const me = solid(i)
        return !here().some((o) => !but.has(o) && o !== i && o.p.distanceTo(i.p) < Math.hypot(...o.model.size) / 2 + Math.hypot(...i.model.size) / 2 && overlaps(me, solid(o)))
      }

      // ── square hold in every wheel and gear ──
      const turnOf = (i: AxleItem) => {
        const js = world(i)
        const j = js.find((x) => x.k === 1 && x.r <= HALF * 1.15 && offLine(x.p, axis).side.length() < 0.6) ?? js.find((x) => x.k === 6 && x.r === -3)
        return j?.u ?? null
      }
      /** turn of a around n to get to b, the short way, as a square sees it */
      const square = (a: Vector3, b: Vector3) => {
        const angle = Math.atan2(a.clone().cross(b).dot(n), a.dot(b))
        return angle - Math.round(angle / (Math.PI / 2)) * (Math.PI / 2)
      }
      const lead = [...rotors].sort((a, b) => Number(b.item.c === 'gear') - Number(a.item.c === 'gear')).map((s) => turnOf(s.item)).find(Boolean) ?? null
      const u = (lead ?? new Vector3(0, 1, 0).applyQuaternion(motor?.item.q ?? new Quaternion())).clone()
      u.addScaledVector(n, -u.dot(n)).normalize()
      const fresh: AxleItem[] = []
      for (const { item } of rotors) {
        const mineU = turnOf(item)
        const pinned = world(item).some((j) => here().some((o) => o !== item && o.model.joints.some((x) => x.k === 2) && world(o).some((x) => x.k === 2 && isJoined(x, j))))
        if (mineU && item.c === 'wheel' && !pinned) {
          const angle = square(mineU, u)
          if (Math.abs(angle) > 0.002) item.q.premultiply(new Quaternion().setFromAxisAngle(n, angle))
        }
        const js = world(item)
        if (js.some((j) => j.k === 1 && j.r <= HALF * 1.15 && offLine(j.p, axis).side.length() < 0.35)) continue
        const docks = js.filter((j) => j.k === 6 && j.r === -3)
        if (!docks.length || !kit.insert || !kit.filler) {
          loose.push(item.name)
          continue
        }
        /** put a part with a dock 3 in one of these bores */
        const seat = (part: AxleItem, dock: Joint) => {
          const own = part.model.joints.find((j) => j.k === 6 && j.r === 3)!
          const basis = (z: Vector3, x: Vector3) => new Matrix4().makeBasis(x, z.clone().cross(x), z)
          const q = new Quaternion().setFromRotationMatrix(basis(dock.n.clone().negate(), dock.u).multiply(basis(own.n, own.u).transpose()))
          part.q.copy(q)
          part.p.copy(dock.p).sub(own.p.clone().applyQuaternion(q))
        }
        // one that is there already: made square, pushed home
        const there = thread.filter((i) => !drop.has(i) && (baseOf(i.id) === kit.insert || baseOf(i.id) === kit.filler || kit.square?.[baseOf(i.id)]) && docks.some((d) => Math.abs(offLine(i.p, axis).t - offLine(d.p, axis).t) < 7) && Math.abs(offLine(i.p, axis).t - offLine(item.p, axis).t) < 10)
        let held = false
        for (const i of there) {
          const id = kit.square?.[baseOf(i.id)] ?? i.id
          if (id !== i.id) Object.assign(i, { id, name: 'High Strength Insert', model: await load(id) })
          const t = offLine(i.p, axis).t
          const dock = [...docks].sort((a, b) => Math.abs(offLine(a.p, axis).t - t) - Math.abs(offLine(b.p, axis).t - t))[0]
          if (held && docks.length > 1 && there.indexOf(i) > 1) drop.add(i)
          else seat(i, dock)
          held = true
        }
        if (held) continue
        for (const id of [kit.insert, kit.filler]) {
          for (const dock of docks) {
            const part = await make(id, 'High Strength Insert', 'shaft')
            seat(part, dock)
            if (id === kit.insert && !free(part, new Set([item, ...old.map((s) => s.item)]))) continue
            items.push(part)
            fresh.push(part)
            held = true
            break
          }
          if (held) break
        }
        if (held) small++
        else loose.push(item.name)
      }

      // ── collars, then the shaft ──
      const collared = thread.some((i) => /Collar/.test(i.name) && !drop.has(i))
      if (!collared) for (const c of collars) {
        const way = Math.sign(c) || 1
        const outside = way === 1 ? to - 1 : from + 1
        const part = await make(kit.collar, 'Shaft Collar', 'shaft')
        const bore = part.model.joints.find((j) => j.k === 0 || j.k === 1 || j.k === 4)!
        const half = Math.abs(bore.p.dot(bore.n))
        part.q.setFromUnitVectors(bore.n, n)
        const middle = bore.p.clone().addScaledVector(bore.n, -bore.p.dot(bore.n)).applyQuaternion(part.q)
        part.p.copy(axis.p).addScaledVector(n, outside + way * (half + 0.3)).sub(middle)
        if (!free(part, new Set(old.map((s) => s.item)))) continue
        items.push(part)
        fresh.push(part)
        small++
        if (way === 1) to = outside + half * 2 + 1
        else from = outside - half * 2 - 1
      }
      const whole = old.find((s) => s.t - s.half < from + 1.5 && s.t + s.half > to - 1.5)
      if (whole) {
        const d = offLine(whole.item.p, axis).side
        whole.item.p.sub(d)
        continue
      }
      const spec = kit.shaft(to - from)
      if (!spec) {
        loose.push(...rotors.map((s) => s.item.name))
        continue
      }
      const shaft = await make(spec.id, spec.name, 'shaft')
      const rod = shaft.model.joints.find((j) => j.k === 3)!
      const basis = (z: Vector3, x: Vector3) => new Matrix4().makeBasis(x, z.clone().cross(x), z)
      shaft.q.setFromRotationMatrix(basis(n, u).multiply(basis(rod.n, rod.u).transpose()))
      // whatever is too long sticks out where there is no motor
      const middle = motor ? (motor.out === 1 ? from + rod.l / 2 : to - rod.l / 2) : (from + to) / 2
      shaft.p.copy(axis.p).addScaledVector(n, middle).sub(rod.p.clone().applyQuaternion(shaft.q))
      old.forEach((s) => drop.add(s.item))
      items.push(shaft)
      shafts++
    }
  }
  items = items.filter((i) => !drop.has(i))
  return { items, shafts, small, loose }
}

export const placed = (i: AxleItem): PlacedPart => ({ id: i.id, p: i.p.toArray() as [number, number, number], q: i.q.clone().normalize().toArray() as [number, number, number, number] })
