// lib/vex/shape.ts — is this the same solid, and how is it turned? Pure maths on triangle lists (9 numbers per triangle, mm).
// Used to find the parts of a CAD file in our library (import-match.ts); scripts/add-part-shapes.mjs runs shapeOf over the library.

import { Matrix4, Quaternion, Vector3 } from 'three'

export type Tris = Float32Array

/** What stays the same however a part lies: skin area (mm²) and how far the skin spreads along its three own axes (mm), largest first. */
export type ShapeSig = [area: number, a: number, b: number, c: number]

export interface Shape {
  sig: ShapeSig
  /** middle of the skin */
  centre: Vector3
  /** own axes, right-handed, same order as the spreads */
  axes: [Vector3, Vector3, Vector3]
}

/** Eigenvectors of a symmetric 3x3 (Jacobi), largest first. */
function principal(m: number[][]): { value: number; axis: Vector3 }[] {
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  for (let sweep = 0; sweep < 24; sweep++) {
    if (Math.abs(m[0][1]) + Math.abs(m[0][2]) + Math.abs(m[1][2]) < 1e-9 * (Math.abs(m[0][0]) + Math.abs(m[1][1]) + Math.abs(m[2][2]))) break
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (!m[p][q]) continue
      const th = (m[q][q] - m[p][p]) / (2 * m[p][q])
      const t = (th < 0 ? -1 : 1) / (Math.abs(th) + Math.sqrt(th * th + 1))
      const c = 1 / Math.sqrt(t * t + 1)
      const s = t * c
      for (let k = 0; k < 3; k++) [m[k][p], m[k][q]] = [c * m[k][p] - s * m[k][q], s * m[k][p] + c * m[k][q]]
      for (let k = 0; k < 3; k++) [m[p][k], m[q][k]] = [c * m[p][k] - s * m[q][k], s * m[p][k] + c * m[q][k]]
      for (let k = 0; k < 3; k++) [v[k][p], v[k][q]] = [c * v[k][p] - s * v[k][q], s * v[k][p] + c * v[k][q]]
    }
  }
  return [0, 1, 2].map((i) => ({ value: m[i][i], axis: new Vector3(v[0][i], v[1][i], v[2][i]).normalize() })).sort((x, y) => y.value - x.value)
}

export function shapeOf(t: Tris): Shape | null {
  let area = 0
  const c = [0, 0, 0]
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  for (let i = 0; i < t.length; i += 9) {
    const ux = t[i + 3] - t[i], uy = t[i + 4] - t[i + 1], uz = t[i + 5] - t[i + 2]
    const wx = t[i + 6] - t[i], wy = t[i + 7] - t[i + 1], wz = t[i + 8] - t[i + 2]
    const a = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2
    if (!(a > 0)) continue
    area += a
    const sum = [t[i] + t[i + 3] + t[i + 6], t[i + 1] + t[i + 4] + t[i + 7], t[i + 2] + t[i + 5] + t[i + 8]]
    for (let j = 0; j < 3; j++) {
      c[j] += (a * sum[j]) / 3
      for (let k = j; k < 3; k++) m[j][k] += (a / 12) * (t[i + j] * t[i + k] + t[i + 3 + j] * t[i + 3 + k] + t[i + 6 + j] * t[i + 6 + k] + sum[j] * sum[k])
    }
  }
  if (!area) return null
  const centre = new Vector3(c[0], c[1], c[2]).divideScalar(area)
  const at = centre.toArray()
  for (let j = 0; j < 3; j++) for (let k = j; k < 3; k++) m[j][k] = m[k][j] = m[j][k] / area - at[j] * at[k]
  const e = principal(m)
  const axes: Shape['axes'] = [e[0].axis, e[1].axis, new Vector3().crossVectors(e[0].axis, e[1].axis)]
  return { sig: [area, ...e.map((x) => Math.sqrt(Math.max(0, x.value)))] as ShapeSig, centre, axes }
}

/** 0 = the same, 1 = at the edge of what two meshes of one part may differ. */
export function sigGap(a: ShapeSig, b: ShapeSig): number {
  const size = Math.max(a[1], b[1])
  let worst = Math.abs(a[0] - b[0]) / Math.max(a[0], b[0]) / 0.06
  for (let i = 1; i < 4; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]) / (0.15 + size * 0.02))
  return worst
}

/** Nearest point on a mesh, over a grid of its triangles. Only finds what lies within `reach`. */
export class Surface {
  private cells = new Map<number, number[]>()
  private low = new Vector3(Infinity, Infinity, Infinity)
  private n: [number, number, number]
  private cell: number
  constructor(private t: Tris, private reach: number) {
    const high = new Vector3(-Infinity, -Infinity, -Infinity)
    for (let i = 0; i < t.length; i += 3) {
      this.low.set(Math.min(this.low.x, t[i]), Math.min(this.low.y, t[i + 1]), Math.min(this.low.z, t[i + 2]))
      high.set(Math.max(high.x, t[i]), Math.max(high.y, t[i + 1]), Math.max(high.z, t[i + 2]))
    }
    this.low.addScalar(-reach)
    const span = high.addScalar(reach).sub(this.low)
    this.cell = Math.max(reach, Math.max(span.x, span.y, span.z) / 48)
    this.n = [Math.ceil(span.x / this.cell) + 1, Math.ceil(span.y / this.cell) + 1, Math.ceil(span.z / this.cell) + 1]
    for (let i = 0; i < t.length; i += 9) {
      const from = [0, 1, 2].map((k) => Math.floor((Math.min(t[i + k], t[i + 3 + k], t[i + 6 + k]) - reach - this.low.getComponent(k)) / this.cell))
      const to = [0, 1, 2].map((k) => Math.floor((Math.max(t[i + k], t[i + 3 + k], t[i + 6 + k]) + reach - this.low.getComponent(k)) / this.cell))
      for (let x = from[0]; x <= to[0]; x++) for (let y = from[1]; y <= to[1]; y++) for (let z = from[2]; z <= to[2]; z++) {
        const key = this.key(x, y, z)
        const list = this.cells.get(key)
        if (list) list.push(i)
        else this.cells.set(key, [i])
      }
    }
  }

  private key(x: number, y: number, z: number) {
    return x < 0 || y < 0 || z < 0 || x >= this.n[0] || y >= this.n[1] || z >= this.n[2] ? -1 : x + this.n[0] * (y + this.n[1] * z)
  }

  /** Distance to the mesh (Infinity beyond reach); the nearest point goes into `out`. */
  near(p: Vector3, out?: Vector3): number {
    const list = this.cells.get(this.key(Math.floor((p.x - this.low.x) / this.cell), Math.floor((p.y - this.low.y) / this.cell), Math.floor((p.z - this.low.z) / this.cell)))
    let best = this.reach * this.reach
    let hit = false
    for (const i of list ?? []) {
      closest(p, this.t, i)
      const d = (p.x - near.x) ** 2 + (p.y - near.y) ** 2 + (p.z - near.z) ** 2
      if (d < best) {
        best = d
        hit = true
        out?.copy(near)
      }
    }
    return hit ? Math.sqrt(best) : Infinity
  }
}

const near = { x: 0, y: 0, z: 0 }
/** Nearest point of triangle i to p → `near` (Ericson, Real-Time Collision Detection 5.1.5). */
function closest(p: Vector3, t: Tris, i: number) {
  const ax = t[i], ay = t[i + 1], az = t[i + 2]
  const abx = t[i + 3] - ax, aby = t[i + 4] - ay, abz = t[i + 5] - az
  const acx = t[i + 6] - ax, acy = t[i + 7] - ay, acz = t[i + 8] - az
  const put = (v: number, w: number) => { near.x = ax + abx * v + acx * w; near.y = ay + aby * v + acy * w; near.z = az + abz * v + acz * w }
  const apx = p.x - ax, apy = p.y - ay, apz = p.z - az
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) return put(0, 0)
  const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) return put(1, 0)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return put(d1 / (d1 - d3), 0)
  const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) return put(0, 1)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return put(0, d2 / (d2 - d6))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    return put(1 - w, w)
  }
  const s = va + vb + vc
  return s ? put(vb / s, vc / s) : put(0, 0)
}

/** Points spread evenly over the skin, the same ones every time. */
export function samples(t: Tris, count: number): Vector3[] {
  const sums = new Float64Array(t.length / 9)
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  let total = 0
  for (let i = 0; i < sums.length; i++) {
    a.fromArray(t, i * 9)
    b.fromArray(t, i * 9 + 3).sub(a)
    c.fromArray(t, i * 9 + 6).sub(a)
    total += b.cross(c).length() / 2
    sums[i] = total
  }
  const out: Vector3[] = []
  let i = 0
  for (let k = 0; k < count; k++) {
    const want = ((k + 0.5) / count) * total
    while (i < sums.length - 1 && sums[i] < want) i++
    let u = (k * 0.754877666) % 1
    let v = (k * 0.569840291) % 1
    if (u + v > 1) [u, v] = [1 - u, 1 - v]
    a.fromArray(t, i * 9)
    b.fromArray(t, i * 9 + 3).sub(a)
    c.fromArray(t, i * 9 + 6).sub(a)
    out.push(a.clone().addScaledVector(b, u).addScaledVector(c, v))
  }
  return out
}

export interface Pose {
  p: Vector3
  q: Quaternion
}

/** Small turn + shift that takes the points `from` closest to `to` (one Gauss-Newton step). */
function nudge(from: Vector3[], to: Vector3[]): Pose | null {
  const mid = from.reduce((s, v) => s.add(v), new Vector3()).divideScalar(from.length)
  const goal = to.reduce((s, v) => s.add(v), new Vector3()).divideScalar(to.length)
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  const r = new Vector3()
  const x = new Vector3(), y = new Vector3()
  for (let i = 0; i < from.length; i++) {
    x.copy(from[i]).sub(mid)
    y.copy(to[i]).sub(goal)
    const l = x.lengthSq()
    const v = x.toArray()
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) m[j][k] += (j === k ? l : 0) - v[j] * v[k]
    r.add(y.cross(x).negate())
  }
  const solve = new Matrix4().set(m[0][0], m[0][1], m[0][2], 0, m[1][0], m[1][1], m[1][2], 0, m[2][0], m[2][1], m[2][2], 0, 0, 0, 0, 1)
  const trace = m[0][0] + m[1][1] + m[2][2]
  for (const k of [0, 5, 10]) solve.elements[k] += trace * 1e-6 // round parts can turn freely: leave that turn alone
  const w = r.applyMatrix4(solve.invert())
  const turn = w.length()
  if (!Number.isFinite(turn)) return null
  const q = new Quaternion().setFromAxisAngle(turn ? w.divideScalar(turn) : w.set(0, 0, 1), Math.min(turn, 0.5))
  return { q, p: goal.sub(mid.applyQuaternion(q)) }
}

/** How close two meshes of one part must lie (mm): coarse and fine triangles of a curve differ by about this much. */
export const FIT_TOL = 0.35

export interface Target {
  shape: Shape
  surface: Surface
  points: Vector3[]
  tris: Tris
}
export function targetOf(tris: Tris): Target | null {
  const shape = shapeOf(tris)
  return shape && { shape, tris, points: samples(tris, 260), surface: new Surface(tris, Math.max(1.5, shape.sig[1] * 0.12)) }
}

/** Place `part` over `body`: the pose of the part + the share of both skins that lie on each other (0 … 1). */
export function fitPart(part: Target, body: Target, good = 0.97): Pose & { score: number } {
  const [a, b, c] = part.shape.axes
  const [, r0, r1, r2] = part.shape.sig
  const same = (x: number, y: number) => Math.abs(x - y) < 0.1 + Math.max(x, y) * 0.03
  const turns: Quaternion[] = []
  const about = (axis: Vector3, deg: number) => new Quaternion().setFromAxisAngle(axis, (deg * Math.PI) / 180)
  const flips = [new Quaternion(), about(a, 180), about(b, 180), about(c, 180)]
  if (same(r0, r1) && same(r1, r2)) for (const x of [0, 90, 180, 270]) for (const y of [0, 90, 180, 270]) for (const z of [0, 45]) turns.push(about(a, x).multiply(about(b, y)).multiply(about(c, z)))
  else if (same(r0, r1) || same(r1, r2)) {
    const [axis, over] = same(r0, r1) ? [c, a] : [a, b]
    // fine steps: half a tooth off and the fit ends on the wrong tooth
    for (let deg = 0; deg < 360; deg += 2) for (const f of [new Quaternion(), about(over, 180)]) turns.push(about(axis, deg).multiply(f))
  } else turns.push(...flips)
  const basis = (s: Shape) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(...s.axes))
  const over = basis(body.shape).multiply(basis(part.shape).invert())

  const p = new Vector3(), hit = new Vector3()
  const tryOut = (pose: Pose, points: Vector3[], steps: number) => {
    for (let k = 0; k < steps; k++) {
      const from: Vector3[] = [], to: Vector3[] = []
      for (const s of points) {
        p.copy(s).applyQuaternion(pose.q).add(pose.p)
        if (body.surface.near(p, hit) < Infinity) {
          from.push(p.clone())
          to.push(hit.clone())
        }
      }
      if (from.length < 12) return
      const n = nudge(from, to)
      if (!n) return
      pose.q.premultiply(n.q).normalize()
      pose.p.applyQuaternion(n.q).add(n.p)
    }
  }
  const share = (pose: Pose, points: Vector3[]) => points.filter((s) => body.surface.near(p.copy(s).applyQuaternion(pose.q).add(pose.p)) < FIT_TOL).length / points.length
  const back = (pose: Pose) => {
    const inv = pose.q.clone().invert()
    return body.points.filter((s) => part.surface.near(p.copy(s).sub(pose.p).applyQuaternion(inv)) < FIT_TOL).length / body.points.length
  }
  const few = part.points.filter((_, i) => i % 4 === 0)
  let start = turns
    .map((t) => {
      const q = over.clone().multiply(t)
      const pose: Pose = { q, p: body.shape.centre.clone().sub(part.shape.centre.clone().applyQuaternion(q)) }
      return { pose, score: share(pose, few) }
    })
    .sort((x, y) => y.score - x.score)
  if (start.length > 8) {
    start = start.slice(0, 40)
    for (const s of start) {
      tryOut(s.pose, few, 4)
      s.score = share(s.pose, few)
    }
    start.sort((x, y) => y.score - x.score)
  }
  let best: (Pose & { score: number }) | null = null
  for (const { pose } of start.slice(0, 8)) {
    tryOut(pose, part.points, 6)
    const score = Math.min(share(pose, part.points), back(pose))
    if (!best || score > best.score) best = { ...pose, score }
    if (score >= good) break
  }
  return best!
}

/** Same outer box but another skin: CAD of motors and brains is drawn with or without what is inside. Tries every way the box can lie;
 * the score is the share of the part's skin found on the body (the body may have more). `turn` makes the body straight (straighten). */
export function fitBox(part: Target, body: Target, turn: Quaternion, mid: Vector3, size: Vector3): Pose & { score: number } {
  let best: (Pose & { score: number }) | null = null
  const p = new Vector3()
  const back = turn.clone().invert()
  const few = part.points.filter((_, i) => i % 4 === 0)
  const share = (pose: Pose, points: Vector3[]) => points.filter((s) => body.surface.near(p.copy(s).applyQuaternion(pose.q).add(pose.p)) < FIT_TOL * 1.6).length / points.length
  const box = boxSize(part.tris)
  for (const q of QUARTERS) {
    const s = box.clone().applyQuaternion(q)
    if (Math.abs(Math.abs(s.x) - size.x) > 1.2 || Math.abs(Math.abs(s.y) - size.y) > 1.2 || Math.abs(Math.abs(s.z) - size.z) > 1.2) continue
    const pose = { q: back.clone().multiply(q), p: mid.clone().applyQuaternion(back) }
    const score = share(pose, few)
    if (!best || score > best.score) best = { ...pose, score }
  }
  if (!best) return { q: new Quaternion(), p: new Vector3(), score: 0 }
  best.score = share(best, part.points)
  return best
}
export const QUARTERS: Quaternion[] = []
for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) {
  const up = new Vector3().setComponent(i % 3, i < 3 ? 1 : -1)
  const face = i === 4 ? new Quaternion(1, 0, 0, 0) : new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up)
  QUARTERS.push(face.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (k * Math.PI) / 2)))
}
export function boxSize(t: Tris) {
  const low = new Vector3(Infinity, Infinity, Infinity), high = new Vector3(-Infinity, -Infinity, -Infinity)
  const v = new Vector3()
  for (let i = 0; i < t.length; i += 3) { v.fromArray(t, i); low.min(v); high.max(v) }
  return high.sub(low)
}

/** Two copies of one part come out of a CAD file with the same triangles in the same order: how was the second one moved? */
export function sameMesh(a: Tris, b: Tris): Pose | null {
  if (a.length !== b.length || a.length < 9) return null
  const at = (t: Tris, i: number) => new Vector3().fromArray(t, i * 3)
  const count = a.length / 3
  const step = Math.max(1, Math.floor(count / 200))
  const o = at(a, 0)
  let i1 = 0, i2 = 0, far = 0
  for (let i = 0; i < count; i += step) {
    const d = at(a, i).distanceTo(o)
    if (d > far) [far, i1] = [d, i]
  }
  const x = at(a, i1).sub(o)
  far = 0
  for (let i = 0; i < count; i += step) {
    const d = at(a, i).sub(o).cross(x).length()
    if (d > far) [far, i2] = [d, i]
  }
  if (!far) return null
  const frame = (t: Tris) => {
    const e0 = at(t, i1).sub(at(t, 0)).normalize()
    const e2 = e0.clone().cross(at(t, i2).sub(at(t, 0))).normalize()
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(e0, e2.clone().cross(e0), e2))
  }
  const q = frame(b).multiply(frame(a).invert()).normalize()
  const p = at(b, 0).sub(o.applyQuaternion(q))
  for (let i = 0; i < count; i += step) if (at(a, i).applyQuaternion(q).add(p).distanceTo(at(b, i)) > 0.05) return null
  return { p, q }
}

/** The way a part looks straight: its biggest flat faces along the axes. For parts that come in at an odd angle. */
export function straighten(t: Tris): Quaternion {
  const bins = new Map<string, Vector3>()
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  for (let i = 0; i < t.length; i += 9) {
    a.fromArray(t, i)
    b.fromArray(t, i + 3).sub(a)
    c.fromArray(t, i + 6).sub(a)
    const n = b.clone().cross(c)
    const l = n.length()
    if (!l) continue
    const d = n.clone().divideScalar(l)
    if (d.x < -1e-3 || (Math.abs(d.x) <= 1e-3 && (d.y < -1e-3 || (Math.abs(d.y) <= 1e-3 && d.z < 0)))) {
      n.negate()
      d.negate()
    }
    const key = `${Math.round(d.x * 40)},${Math.round(d.y * 40)},${Math.round(d.z * 40)}`
    const sum = bins.get(key)
    if (sum) sum.add(n)
    else bins.set(key, n)
  }
  const faces = Array.from(bins.values()).sort((x, y) => y.length() - x.length())
  if (!faces.length) return new Quaternion()
  const up = faces[0].clone().normalize()
  const side = (faces.find((f) => Math.abs(f.dot(up)) < 0.02 * f.length()) ?? (Math.abs(up.x) < 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0))).clone()
  side.addScaledVector(up, -side.dot(up)).normalize()
  const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, up, side.clone().cross(up))).invert()
  // already straight: keep it as drawn
  const straight = [up, side].every((v) => Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) > 0.99999)
  return straight ? new Quaternion() : turn
}

/** Fewer triangles: points that share a small cell become one. Good enough to look at; joints are found on the full mesh. */
export function thin(t: Tris, size: number[], share: number): Tris {
  for (let cells = 420; ; cells *= 0.75) {
    const cell = Math.max(...size) / cells
    const at = new Map<string, number>()
    const key = (i: number) => `${Math.round(t[i] / cell)},${Math.round(t[i + 1] / cell)},${Math.round(t[i + 2] / cell)}`
    const spot = (i: number) => {
      const k = key(i)
      const hit = at.get(k)
      if (hit !== undefined) return hit
      at.set(k, i)
      return i
    }
    const out: number[] = []
    for (let i = 0; i < t.length; i += 9) {
      const [a, b, c] = [spot(i), spot(i + 3), spot(i + 6)]
      if (a !== b && b !== c && a !== c) for (const j of [a, b, c]) out.push(t[j], t[j + 1], t[j + 2])
    }
    if (out.length / 9 <= share || cells < 40) return new Float32Array(out)
  }
}
