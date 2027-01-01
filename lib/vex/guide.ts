// lib/vex/guide.ts — take-apart order of a model, as pure maths. Used by components/vex/builder/engine.ts.
// Finds which part can come off now (its joints let it slide out and nothing stands in the way), takes it, repeats.
// The build guide is the same list backwards.

import { Quaternion, Vector3 } from 'three'
import { isJoined, joinMode, jointSegment, type Joint } from './snap'

export interface GuidePart {
  id: string
  p: Vector3
  q: Quaternion
  /** world joints */
  joints: Joint[]
  /** outer box, part space, mm */
  size: number[]
  /** triangle corners x,y,z…, part space, mm (shared by copies of the same part) */
  tris: Float32Array
  /** beam, plate, channel: a building starts with one of these */
  frame?: boolean
}
export interface GuideMove {
  /** index in the list given to planGuide */
  part: number
  /** way out */
  dir: Vector3
  dist: number
  /** world points of the joints it lets go of: guide lines start here */
  anchors: Vector3[]
}
/** Build order: steps[0] is the part everything else is put on. */
export type GuideStep = GuideMove[]

const CELL = 1 // mm
const MIN_CELLS = 3 // fewer overlapping cells = just touching
const MAX_AXES = 12
const MAX_GROUP = 8
const MAX_ANCHORS = 4
const WORLD = [new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)]

/** What a part covers when looked at along one axis: nearest and farthest point per cell, its outline shaved by one cell. */
interface Shadow {
  x: number
  y: number
  w: number
  h: number
  lo: Float32Array
  hi: Float32Array
}

function shadow(part: GuidePart, n: Vector3): Shadow {
  const u = (Math.abs(n.y) < 0.9 ? WORLD[0] : WORLD[1]).clone().cross(n).normalize()
  const v = n.clone().cross(u)
  const back = part.q.clone().invert()
  const [lu, lv, ln] = [u, v, n].map((a) => a.clone().applyQuaternion(back))
  const [ou, ov, on] = [u, v, n].map((a) => a.dot(part.p))
  const t = part.tris
  const flat = new Float32Array(t.length)
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < t.length; i += 3) {
    const a = (flat[i] = (t[i] * lu.x + t[i + 1] * lu.y + t[i + 2] * lu.z + ou) / CELL)
    const b = (flat[i + 1] = (t[i] * lv.x + t[i + 1] * lv.y + t[i + 2] * lv.z + ov) / CELL)
    flat[i + 2] = t[i] * ln.x + t[i + 1] * ln.y + t[i + 2] * ln.z + on
    if (a < x0) x0 = a
    if (a > x1) x1 = a
    if (b < y0) y0 = b
    if (b > y1) y1 = b
  }
  const x = Math.floor(x0)
  const y = Math.floor(y0)
  const w = Math.max(1, Math.ceil(x1) - x + 1)
  const h = Math.max(1, Math.ceil(y1) - y + 1)
  const lo = new Float32Array(w * h).fill(Infinity)
  const hi = new Float32Array(w * h).fill(-Infinity)
  for (let i = 0; i < flat.length; i += 9) {
    const ax = flat[i], ay = flat[i + 1], bx = flat[i + 3], by = flat[i + 4], cx = flat[i + 6], cy = flat[i + 7]
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (Math.abs(area) < 1e-6) continue // seen edge-on
    const c0 = Math.ceil(Math.min(ax, bx, cx) - 0.5)
    const c1 = Math.floor(Math.max(ax, bx, cx) - 0.5)
    const r0 = Math.ceil(Math.min(ay, by, cy) - 0.5)
    const r1 = Math.floor(Math.max(ay, by, cy) - 0.5)
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const px = c + 0.5, py = r + 0.5
        const kb = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / area
        const kc = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area
        if (kb < 0 || kc < 0 || kb + kc > 1) continue
        const z = flat[i + 2] + kb * (flat[i + 5] - flat[i + 2]) + kc * (flat[i + 8] - flat[i + 2])
        const at = (r - y) * w + c - x
        if (z < lo[at]) lo[at] = z
        if (z > hi[at]) hi[at] = z
      }
    }
  }
  const inner = new Float32Array(w * h).fill(Infinity)
  for (let r = 1; r < h - 1; r++) {
    for (let c = 1; c < w - 1; c++) {
      const at = r * w + c
      if (lo[at] !== Infinity && lo[at - 1] !== Infinity && lo[at + 1] !== Infinity && lo[at - w] !== Infinity && lo[at + w] !== Infinity) inner[at] = lo[at]
    }
  }
  return { x, y, w, h, lo: inner, hi }
}

/** Which sides of `a` does `b` block along the axis: [+n, -n]. */
function blocks(a: Shadow, b: Shadow): [boolean, boolean] {
  const x0 = Math.max(a.x, b.x)
  const x1 = Math.min(a.x + a.w, b.x + b.w)
  const y0 = Math.max(a.y, b.y)
  const y1 = Math.min(a.y + a.h, b.y + b.h)
  let front = 0
  let behind = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y - a.y) * a.w + x - a.x
      const j = (y - b.y) * b.w + x - b.x
      if (a.lo[i] === Infinity || b.lo[j] === Infinity) continue
      const gap = b.lo[j] + b.hi[j] - a.lo[i] - a.hi[i]
      if (gap > 0.6) front++
      else if (gap < -0.6) behind++
    }
  }
  return [front >= MIN_CELLS, behind >= MIN_CELLS]
}

export function planGuide(parts: GuidePart[]): GuideStep[] {
  const n = parts.length
  if (!n) return []
  const radius = parts.map((p) => Math.hypot(...p.size) / 2)

  // Directions to try: up/down, the sides, then the axes of the joints. Direction 2i = +axis i, 2i+1 = -axis i.
  const axes = WORLD.map((a) => a.clone())
  const axisOf = (d: Vector3) => axes.findIndex((a) => Math.abs(a.dot(d)) > 0.999)
  for (const p of parts) for (const j of p.joints) if (axes.length < MAX_AXES && axisOf(j.n) < 0) axes.push(j.n.clone())
  const dirs = axes.flatMap((a) => [a, a.clone().negate()])
  const every = 2 ** dirs.length - 1
  /** Bits of the ways along `d` (both = either way). */
  const bits = (d: Vector3, both: boolean) => {
    const i = axisOf(d)
    if (i < 0) return 0
    return both ? 3 << (i * 2) : 1 << (i * 2 + (axes[i].dot(d) > 0 ? 0 : 1))
  }

  // Joints: may[i][j] = ways part i can leave part j
  const may: Map<number, number>[] = parts.map(() => new Map())
  const holds: Vector3[][][] = parts.map(() => [])
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (parts[i].p.distanceTo(parts[j].p) > radius[i] + radius[j] + 2) continue
      let a = every
      let b = every
      const at: Vector3[] = []
      for (const x of parts[i].joints) {
        for (const y of parts[j].joints) {
          const mode = joinMode(x, y)
          if (!mode || mode === 'flush' || !isJoined(x, y)) continue
          if (mode === 'peg') {
            const peg = x.k === 2 ? x : y
            const tip = bits(peg.n, false)
            const root = bits(peg.n.clone().negate(), false)
            a &= x === peg ? root : tip
            b &= x === peg ? tip : root
          } else if (mode === 'dock') {
            a &= bits(x.n.clone().negate(), false)
            b &= bits(y.n.clone().negate(), false)
          } else {
            const both = bits((x.k === 3 ? x : y).n, true)
            a &= both
            b &= both
          }
          const hole = x.k === 2 || x.k === 3 ? y : x
          at.push(jointSegment(hole)[0])
        }
      }
      if (!at.length) continue
      may[i].set(j, a)
      may[j].set(i, b)
      holds[i][j] = holds[j][i] = at
    }
  }

  // Obstacles: wall[i][j] = ways part j blocks part i, worked out when first asked
  const shadows: (Shadow | undefined)[][] = parts.map(() => [])
  const look = (i: number, axis: number) => (shadows[i][axis] ??= shadow(parts[i], axes[axis]))
  const walls: (number | undefined)[][] = parts.map(() => [])
  const wall = (i: number, j: number) => {
    const known = walls[i][j]
    if (known !== undefined) return known
    let a = 0
    let b = 0
    axes.forEach((_, k) => {
      const [front, behind] = blocks(look(i, k), look(j, k))
      if (front) { a |= 1 << (k * 2); b |= 2 << (k * 2) }
      if (behind) { a |= 2 << (k * 2); b |= 1 << (k * 2) }
    })
    walls[i][j] = a
    walls[j][i] = b
    return a
  }

  const left = new Set(parts.map((_, i) => i))
  const degree = (i: number) => {
    let d = 0
    may[i].forEach((_, j) => left.has(j) && d++)
    return d
  }
  const pieces = (without: Set<number>) => {
    const seen = new Set(without)
    let count = 0
    left.forEach((s) => {
      if (seen.has(s)) return
      count++
      const todo = [s]
      seen.add(s)
      while (todo.length) may[todo.pop()!].forEach((_, j) => { if (left.has(j) && !seen.has(j)) { seen.add(j); todo.push(j) } })
    })
    return count
  }

  const middle = parts.reduce((s, p) => s.add(p.p), new Vector3()).divideScalar(n)
  const reach = Math.max(1, ...parts.map((p) => p.p.distanceTo(middle)))
  // Start with the big low piece of the frame, as a person would; no frame = the part that holds the most
  const floor = Math.min(...parts.map((p) => p.p.y))
  const ground = (i: number) => radius[i] - (parts[i].p.y - floor) * 0.7
  const frame = parts.flatMap((p, i) => (p.frame && may[i].size ? [i] : []))
  const base = frame.length
    ? frame.reduce((a, b) => (ground(b) - ground(a) > 1 || (Math.abs(ground(b) - ground(a)) <= 1 && may[b].size > may[a].size) ? b : a))
    : parts.map((_, i) => i).reduce((a, b) => (may[b].size - may[a].size || radius[b] - radius[a]) > 0 ? b : a)

  /** Nicest of the free ways out: up, or away from the middle; down only when there is no other. */
  const wayOut = (i: number, free: number) => {
    const out = parts[i].p.clone().sub(middle).divideScalar(reach)
    let best = -1
    let score = -Infinity
    dirs.forEach((d, k) => {
      if (!(free & (1 << k))) return
      const s = d.dot(out) + (d.y > 0.9 ? 0.25 : d.y < -0.9 ? -0.6 : 0) - (k > 5 ? 0.1 : 0)
      if (s > score) { score = s; best = k }
    })
    return { k: best, score }
  }
  const free = (i: number) => {
    let f = every
    left.forEach((j) => {
      if (j === i || !f) return
      f &= may[i].get(j) ?? every
      if (f) f &= ~wall(i, j)
    })
    return f
  }
  const move = (i: number, dir: Vector3, group: Set<number>): GuideMove => {
    const local = dir.clone().applyQuaternion(parts[i].q.clone().invert())
    const long = Math.abs(local.x) * parts[i].size[0] + Math.abs(local.y) * parts[i].size[1] + Math.abs(local.z) * parts[i].size[2]
    const anchors: Vector3[] = []
    left.forEach((j) => {
      if (group.has(j)) return
      for (const p of holds[i][j] ?? []) if (anchors.length < MAX_ANCHORS && !anchors.some((a) => a.clone().sub(p).cross(dir).length() < 1)) anchors.push(p)
    })
    return { part: i, dir: dir.clone(), dist: Math.min(120, Math.max(30, long + 20)), anchors: anchors.length ? anchors : [parts[i].p.clone()] }
  }

  const off: GuideStep[] = []
  let last: Vector3 | null = null
  while (left.size > 1) {
    const now = pieces(new Set())
    const able: { i: number; k: number; deg: number; score: number }[] = []
    left.forEach((i) => {
      if (i === base) return
      const f = free(i)
      if (!f) return
      const { k, score } = wayOut(i, f)
      const deg = degree(i)
      const splits = deg > 1 ? Math.max(0, pieces(new Set([i])) - now) : 0
      const p = parts[i].p
      able.push({ i, k, deg, score: splits * 100 + deg * 3 - (p.distanceTo(parts[base].p) / reach) * 5 + (last ? (p.distanceTo(last) / reach) * 3 : 0) - score * 2 })
    })
    const group = new Set<number>()
    const ways = new Map<number, number>()
    if (able.length) {
      able.sort((a, b) => a.score - b.score)
      const lead = able[0]
      const limit = Math.max(now, pieces(new Set([lead.i])))
      for (const c of able) {
        if (group.size >= MAX_GROUP) break
        if (c !== lead && (parts[c.i].id !== parts[lead.i].id || c.deg !== lead.deg || pieces(new Set(Array.from(group).concat(c.i))) > limit)) continue
        group.add(c.i)
        ways.set(c.i, c.k)
      }
    } else {
      // Everything holds everything (a loop): take the part with the least in its way
      let best = { i: -1, k: 0, n: Infinity }
      left.forEach((i) => {
        if (i === base) return
        dirs.forEach((_, k) => {
          let bad = 0
          left.forEach((j) => { if (j !== i && ((may[i].get(j) ?? every) & ~wall(i, j) & (1 << k)) === 0) bad++ })
          if (bad < best.n) best = { i, k, n: bad }
        })
      })
      group.add(best.i)
      ways.set(best.i, best.k)
    }
    const step = Array.from(group, (i) => move(i, dirs[ways.get(i)!], group))
    off.push(step)
    last = parts[step[0].part].p
    group.forEach((i) => left.delete(i))
  }
  left.forEach((i) => off.push([{ part: i, dir: WORLD[0].clone(), dist: 60, anchors: [] }]))
  return off.reverse()
}

/** One page of the building guide: moves done one after the other, first in = first in the list. */
export type GuideStage = GuideStep[]
const MAX_KINDS = 5
const MAX_MOVES = 8

/** The order put together to steps a person can follow: a robot of 300 parts is some 30 steps, not 180.
 *  The first part of the order (what everything is put on) is not in a stage. */
export function stagesOf(order: GuideStep[], idOf: (part: number) => string): GuideStage[] {
  const rest = order.slice(1)
  const room = Math.min(16, Math.max(4, Math.ceil(rest.reduce((n, s) => n + s.length, 0) / 24)))
  const stages: GuideStage[] = []
  let count = 0
  let kinds = new Set<string>()
  for (const step of rest) {
    const ids = step.map((m) => idOf(m.part))
    const now = stages[stages.length - 1]
    if (now && count + step.length <= room && now.length < MAX_MOVES && new Set([...Array.from(kinds), ...ids]).size <= MAX_KINDS) {
      now.push(step)
      count += step.length
    } else {
      stages.push([step])
      count = step.length
      kinds = new Set()
    }
    ids.forEach((id) => kinds.add(id))
  }
  return stages
}
