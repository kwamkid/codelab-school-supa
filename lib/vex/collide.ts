// lib/vex/collide.ts — do two placed parts run into each other? Pure maths, used by components/vex/builder/engine.ts.
// Edges of one part are followed through the other: a point of an edge that lies deeper than TOUCH inside is an overlap.
// What belongs together does not count: a pin or axle in its hole, a tyre on its hub, a battery in its clip.

import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three'
import { isJoined, joinMode, type Family, type Joint } from './snap'

export interface Solid {
  p: Vector3
  q: Quaternion
  /** world joints */
  joints: Joint[]
  /** triangle corners x,y,z…, part space, mm (shared by copies of the same part) */
  tris: Float32Array
}

/** Deeper than this (mm) is an overlap. Threads, tight fits and rounding stay below it; a V5 sheet is only 1.6 thick. */
const TOUCH: Record<Family, number> = { iq: 0.95, v5: 0.72 }
/** Room around a pin or axle: its collar and the rim of the hole. */
const RIM = 2
const LEAF = 6
/** places looked at to see whether a part sits inside another one */
const SPOTS = 40
const EPS = 1e-9

/** Box tree over the triangles of one part. */
interface Tree {
  t: Float32Array
  /** 6 numbers per node: low corner, high corner */
  box: Float32Array
  /** per node: right child (the left one follows directly), or -1 - first item for a leaf */
  next: Int32Array
  count: Int32Array
  items: Int32Array
}
const trees = new WeakMap<Float32Array, Tree>()

function treeOf(t: Float32Array): Tree {
  const known = trees.get(t)
  if (known) return known
  const n = t.length / 9
  const items = Int32Array.from({ length: n }, (_, i) => i)
  const mid = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) mid[i * 3 + a] = (t[i * 9 + a] + t[i * 9 + 3 + a] + t[i * 9 + 6 + a]) / 3
  const box: number[] = []
  const next: number[] = []
  const count: number[] = []
  const build = (from: number, to: number) => {
    const me = next.length
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (let i = from; i < to; i++) for (let k = 0; k < 9; k++) {
      const v = t[items[i] * 9 + k]
      const a = k % 3
      if (v < b[a]) b[a] = v
      if (v > b[a + 3]) b[a + 3] = v
    }
    box.push(...b)
    next.push(-1 - from)
    count.push(to - from)
    if (to - from <= LEAF) return
    const size = [b[3] - b[0], b[4] - b[1], b[5] - b[2]]
    const axis = size.indexOf(Math.max(...size))
    items.subarray(from, to).sort((x, y) => mid[x * 3 + axis] - mid[y * 3 + axis])
    const half = (from + to) >> 1
    build(from, half)
    next[me] = next.length
    build(half, to)
  }
  if (n) build(0, n)
  const tree = { t, box: Float32Array.from(box), next: Int32Array.from(next), count: Int32Array.from(count), items }
  trees.set(t, tree)
  return tree
}

/** Do the slow part of the first look at a mesh now. */
export const prepare = (tris: Float32Array) => void treeOf(tris)

/** Calls `visit` with every triangle in a box that passes `test`; stops when `visit` returns true. */
function walk(tree: Tree, test: (box: Float32Array, at: number) => boolean, visit: (at: number) => boolean | void): boolean {
  const todo = tree.next.length ? [0] : []
  while (todo.length) {
    const i = todo.pop()!
    if (!test(tree.box, i * 6)) continue
    if (tree.next[i] >= 0) {
      todo.push(tree.next[i], i + 1)
      continue
    }
    const from = -1 - tree.next[i]
    for (let k = from; k < from + tree.count[i]; k++) if (visit(tree.items[k] * 9)) return true
  }
  return false
}

const inBox = (lo: Vector3, hi: Vector3) => (b: Float32Array, i: number) =>
  b[i] <= hi.x && b[i + 3] >= lo.x && b[i + 1] <= hi.y && b[i + 4] >= lo.y && b[i + 2] <= hi.z && b[i + 5] >= lo.z

/** Where the line from `o` along `d` (0…1) goes through triangle `i`: the share of d, minus when it comes out of the part. */
function cross(t: Float32Array, i: number, o: Vector3, d: Vector3): { at: number; into: boolean } | null {
  const ex = t[i + 3] - t[i], ey = t[i + 4] - t[i + 1], ez = t[i + 5] - t[i + 2]
  const fx = t[i + 6] - t[i], fy = t[i + 7] - t[i + 1], fz = t[i + 8] - t[i + 2]
  const hx = d.y * fz - d.z * fy, hy = d.z * fx - d.x * fz, hz = d.x * fy - d.y * fx
  const det = ex * hx + ey * hy + ez * hz
  if (Math.abs(det) < EPS) return null
  const sx = o.x - t[i], sy = o.y - t[i + 1], sz = o.z - t[i + 2]
  const u = (sx * hx + sy * hy + sz * hz) / det
  if (u < 0 || u > 1) return null
  const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex
  const v = (d.x * qx + d.y * qy + d.z * qz) / det
  if (v < 0 || u + v > 1) return null
  return { at: (fx * qx + fy * qy + fz * qz) / det, into: det > 0 }
}

const lineTest = (o: Vector3, d: Vector3, end: number) => (b: Float32Array, i: number) => {
  let from = 0
  let to = end
  for (let a = 0; a < 3; a++) {
    const oa = a === 0 ? o.x : a === 1 ? o.y : o.z
    const da = a === 0 ? d.x : a === 1 ? d.y : d.z
    if (Math.abs(da) < EPS) {
      if (oa < b[i + a] || oa > b[i + a + 3]) return false
      continue
    }
    const x = (b[i + a] - oa) / da
    const y = (b[i + a + 3] - oa) / da
    from = Math.max(from, Math.min(x, y))
    to = Math.min(to, Math.max(x, y))
    if (from > to) return false
  }
  return true
}

const va = new Vector3()
const vb = new Vector3()
const vc = new Vector3()
const ab = new Vector3()
const ac = new Vector3()
const ap = new Vector3()
const near = new Vector3()

/** Squared distance from p to triangle i (Ericson, Real-Time Collision Detection 5.1.5). */
function distSq(t: Float32Array, i: number, p: Vector3): number {
  va.fromArray(t, i)
  vb.fromArray(t, i + 3)
  vc.fromArray(t, i + 6)
  ab.subVectors(vb, va)
  ac.subVectors(vc, va)
  ap.subVectors(p, va)
  const d1 = ab.dot(ap)
  const d2 = ac.dot(ap)
  if (d1 <= 0 && d2 <= 0) return ap.lengthSq()
  ap.subVectors(p, vb)
  const d3 = ab.dot(ap)
  const d4 = ac.dot(ap)
  if (d3 >= 0 && d4 <= d3) return ap.lengthSq()
  const c = d1 * d4 - d3 * d2
  if (c <= 0 && d1 >= 0 && d3 <= 0) return near.copy(va).addScaledVector(ab, d1 / (d1 - d3)).distanceToSquared(p)
  ap.subVectors(p, vc)
  const d5 = ab.dot(ap)
  const d6 = ac.dot(ap)
  if (d6 >= 0 && d5 <= d6) return ap.lengthSq()
  const b = d5 * d2 - d1 * d6
  if (b <= 0 && d2 >= 0 && d6 <= 0) return near.copy(va).addScaledVector(ac, d2 / (d2 - d6)).distanceToSquared(p)
  const a = d3 * d6 - d5 * d4
  if (a <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return near.copy(vb).addScaledVector(ap.subVectors(vc, vb), (d4 - d3) / (d4 - d3 + d5 - d6)).distanceToSquared(p)
  const sum = 1 / (a + b + c)
  return near.copy(va).addScaledVector(ab, b * sum).addScaledVector(ac, c * sum).distanceToSquared(p)
}

const OUT = [new Vector3(0.31, 0.87, 0.38), new Vector3(-0.77, 0.21, 0.6), new Vector3(0.52, -0.33, 0.79)].map((v) => v.normalize())

/** Inside the part and further than `touch` from its skin. */
function isDeep(tree: Tree, p: Vector3, touch: number): boolean {
  const lo = new Vector3(p.x - touch, p.y - touch, p.z - touch)
  const hi = new Vector3(p.x + touch, p.y + touch, p.z + touch)
  if (walk(tree, inBox(lo, hi), (i) => distSq(tree.t, i, p) < touch * touch)) return false
  // three ways out, best of three: a ray may slip through a seam
  const inside = OUT.filter((d) => {
    let n = 0
    walk(tree, lineTest(p, d, Infinity), (i) => {
      const hit = cross(tree.t, i, p, d)
      if (hit && hit.at > 0) n++
    })
    return n % 2 === 1
  })
  return inside.length >= 2
}

interface Axis {
  p: Vector3
  n: Vector3
  r: number
}

/** Edges of `a` that run deep inside `b`. */
function pierces(a: Solid, b: Solid, spared: Axis[], touch: number): boolean {
  const ta = treeOf(a.tris)
  const tb = treeOf(b.tris)
  if (!ta.next.length || !tb.next.length) return false
  const back = b.q.clone().invert()
  const turn = back.clone().multiply(a.q)
  const move = a.p.clone().sub(b.p).applyQuaternion(back)
  const axes = spared.map((s) => ({ p: s.p.clone().sub(b.p).applyQuaternion(back), n: s.n.clone().applyQuaternion(back), r: s.r }))
  const free = (p: Vector3) => {
    for (const s of axes) {
      ap.subVectors(p, s.p)
      const along = ap.dot(s.n)
      if (ap.lengthSq() - along * along < s.r * s.r) return true
    }
    return false
  }
  const deep = (p: Vector3) => !free(p) && isDeep(tb, p, touch)
  const from = new Vector3()
  const to = new Vector3()
  const d = new Vector3()
  const p = new Vector3()
  const t = a.tris
  // swallowed whole (a nut inside a wide spacer): no edge goes through a wall, so look at spots all over it
  const faces = t.length / 9
  const box = tb.box
  for (let i = 0; i < SPOTS; i++) {
    const f = Math.floor((i * faces) / SPOTS) * 9
    p.set(t[f] + t[f + 3] + t[f + 6], t[f + 1] + t[f + 4] + t[f + 7], t[f + 2] + t[f + 5] + t[f + 8]).divideScalar(3).applyQuaternion(turn).add(move)
    if (p.x > box[0] && p.y > box[1] && p.z > box[2] && p.x < box[3] && p.y < box[4] && p.z < box[5] && deep(p)) return true
  }
  const u = b.tris
  // |turn| for the box of a turned box
  const m = new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(turn)).elements
  const ba = ta.box
  const bb = tb.box
  const c = new Vector3()
  /** Both trees at once: `list` = parts of b's tree that may touch this part of a's. True = found a deep edge. */
  const visit = (node: number, list: number[]): boolean => {
    const o = node * 6
    const hx = (ba[o + 3] - ba[o]) / 2, hy = (ba[o + 4] - ba[o + 1]) / 2, hz = (ba[o + 5] - ba[o + 2]) / 2
    c.set(ba[o] + hx, ba[o + 1] + hy, ba[o + 2] + hz).applyQuaternion(turn).add(move)
    const wx = Math.abs(m[0]) * hx + Math.abs(m[3]) * hy + Math.abs(m[6]) * hz + 1e-4
    const wy = Math.abs(m[1]) * hx + Math.abs(m[4]) * hy + Math.abs(m[7]) * hz + 1e-4
    const wz = Math.abs(m[2]) * hx + Math.abs(m[5]) * hy + Math.abs(m[8]) * hz + 1e-4
    const x0 = c.x - wx, x1 = c.x + wx, y0 = c.y - wy, y1 = c.y + wy, z0 = c.z - wz, z1 = c.z + wz
    const wide = Math.max(wx, wy, wz) * 2
    const leaf = ta.next[node] < 0
    const keep: number[] = []
    const todo = [...list]
    while (todo.length) {
      const k = todo.pop()!
      const q = k * 6
      if (bb[q] > x1 || bb[q + 3] < x0 || bb[q + 1] > y1 || bb[q + 4] < y0 || bb[q + 2] > z1 || bb[q + 5] < z0) continue
      if (tb.next[k] < 0 || (!leaf && Math.max(bb[q + 3] - bb[q], bb[q + 4] - bb[q + 1], bb[q + 5] - bb[q + 2]) < wide)) keep.push(k)
      else todo.push(k + 1, tb.next[k])
    }
    if (!keep.length) return false
    if (!leaf) return visit(node + 1, keep) || visit(ta.next[node], keep)
    const first = -1 - ta.next[node]
    for (let n = first; n < first + ta.count[node]; n++) if (edges(ta.items[n] * 9, keep)) return true
    return false
  }
  const edges = (i: number, leaves: number[]): boolean => {
    for (let e = 0; e < 3; e++) {
      const x = i + e * 3
      const y = i + ((e + 1) % 3) * 3
      // every edge belongs to two triangles: take it once
      if (t[x] > t[y] || (t[x] === t[y] && (t[x + 1] > t[y + 1] || (t[x + 1] === t[y + 1] && t[x + 2] > t[y + 2])))) continue
      from.fromArray(t, x).applyQuaternion(turn).add(move)
      to.fromArray(t, y).applyQuaternion(turn).add(move)
      d.subVectors(to, from)
      const passes = lineTest(from, d, 1)
      const hits: { at: number; into: boolean }[] = []
      for (const k of leaves) {
        if (!passes(bb, k * 6)) continue
        const start = -1 - tb.next[k]
        for (let n = start; n < start + tb.count[k]; n++) {
          const hit = cross(u, tb.items[n] * 9, from, d)
          if (hit && hit.at >= 0 && hit.at <= 1) hits.push(hit)
        }
      }
      if (!hits.length) continue
      hits.sort((g, h) => g.at - h.at)
      if (!hits[0].into && (deep(p.copy(from)) || deep(p.copy(from).addScaledVector(d, hits[0].at / 2)))) return true
      for (let h = 0; h < hits.length; h++) {
        if (!hits[h].into) continue
        const end = hits[h + 1]?.at ?? 1
        if (h === hits.length - 1 && deep(p.copy(to))) return true
        if (deep(p.copy(from).addScaledVector(d, (hits[h].at + end) / 2))) return true
      }
    }
    return false
  }
  return visit(0, [0])
}

export function overlaps(a: Solid, b: Solid): boolean {
  const spared: Axis[] = []
  for (const x of a.joints) {
    for (const y of b.joints) {
      const mode = joinMode(x, y)
      if (!mode || mode === 'flush' || !isJoined(x, y)) continue
      if (mode === 'ring' || mode === 'dock') return false
      spared.push({ p: x.p, n: x.n, r: Math.max(x.r, y.r) + RIM })
    }
  }
  const touch = TOUCH[a.joints[0]?.f ?? b.joints[0]?.f ?? 'iq']
  return pierces(a, b, spared, touch) || pierces(b, a, spared, touch)
}
