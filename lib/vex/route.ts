// lib/vex/route.ts — finds a way for a cable or tube around the parts and above the floor. Pure maths.
// The parts are turned into a grid that knows how far the nearest surface is; the way is searched on that grid (A*),
// pulled tight, and the finished curve is checked against the real triangles.

import { Quaternion, Vector3 } from 'three'

export interface Solid {
  uid: number
  p: Vector3
  q: Quaternion
  /** triangles, part space */
  tris: Float32Array
  /** surface points, part space: `cloudOf(tris)` */
  cloud: Float32Array
  radius: number
}

/** Distance between surface points, mm */
const GRAIN = 3.5
/** Further away than this is just "free", mm */
const FAR = 10
const MAX_CELLS = 2_000_000
const MARGIN = 60
/** Leans the search towards the goal: many times faster, the way is a little longer at most (a line is dragged live) */
const HURRY = 1.6

/** Points spread over the surface, one per GRAIN cube. */
export function cloudOf(tris: Float32Array): Float32Array {
  const seen = new Set<number>()
  const out: number[] = []
  const key = (v: number) => Math.round(v / GRAIN) + 1024
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  for (let i = 0; i < tris.length; i += 9) {
    a.fromArray(tris, i)
    b.fromArray(tris, i + 3).sub(a)
    c.fromArray(tris, i + 6).sub(a)
    const n = Math.max(1, Math.ceil(Math.max(b.length(), c.length(), b.distanceTo(c)) / (GRAIN * 0.7)))
    for (let u = 0; u <= n; u++) {
      for (let v = 0; v <= n - u; v++) {
        const x = a.x + (b.x * u + c.x * v) / n
        const y = a.y + (b.y * u + c.y * v) / n
        const z = a.z + (b.z * u + c.z * v) / n
        const k = (key(x) * 2048 + key(y)) * 2048 + key(z)
        if (seen.has(k)) continue
        seen.add(k)
        out.push(x, y, z)
      }
    }
  }
  return new Float32Array(out)
}

export class Space {
  private cell = 4
  private low = new Vector3()
  private n: [number, number, number] = [1, 1, 1]
  /** distance to the nearest surface, mm (FAR = nothing near) */
  private gap: Float32Array
  /** the part it belongs to, index + 1 */
  private owner: Uint16Array
  private cost: Float32Array
  private from: Int32Array
  private round: Uint16Array
  private turn = 0

  constructor(private solids: Solid[]) {
    const high = new Vector3(-Infinity, -Infinity, -Infinity)
    this.low.set(Infinity, Infinity, Infinity)
    const clouds = solids.map((s) => {
      const out = new Float32Array(s.cloud.length)
      const v = new Vector3()
      for (let i = 0; i < out.length; i += 3) {
        v.fromArray(s.cloud, i).applyQuaternion(s.q).add(s.p)
        this.low.min(v)
        high.max(v)
        v.toArray(out, i)
      }
      return out
    })
    this.low.addScalar(-MARGIN)
    this.low.y = 0
    const size = high.addScalar(MARGIN).sub(this.low)
    this.cell = Math.max(4, Math.cbrt((size.x * size.y * size.z) / MAX_CELLS))
    this.n = [size.x, size.y, size.z].map((v) => Math.max(2, Math.ceil(v / this.cell) + 1)) as [number, number, number]
    const [nx, ny, nz] = this.n
    const total = nx * ny * nz
    this.gap = new Float32Array(total).fill(FAR)
    this.owner = new Uint16Array(total)
    this.cost = new Float32Array(total)
    this.from = new Int32Array(total)
    this.round = new Uint16Array(total)
    const reach = Math.ceil(FAR / this.cell)
    clouds.forEach((cloud, part) => {
      for (let i = 0; i < cloud.length; i += 3) {
        const x = (cloud[i] - this.low.x) / this.cell
        const y = (cloud[i + 1] - this.low.y) / this.cell
        const z = (cloud[i + 2] - this.low.z) / this.cell
        for (let cy = Math.max(0, Math.round(y) - reach); cy <= Math.min(ny - 1, Math.round(y) + reach); cy++) {
          for (let cz = Math.max(0, Math.round(z) - reach); cz <= Math.min(nz - 1, Math.round(z) + reach); cz++) {
            for (let cx = Math.max(0, Math.round(x) - reach); cx <= Math.min(nx - 1, Math.round(x) + reach); cx++) {
              const d = Math.sqrt((cx - x) ** 2 + (cy - y) ** 2 + (cz - z) ** 2) * this.cell
              const at = (cy * nz + cz) * nx + cx
              if (d >= this.gap[at]) continue
              this.gap[at] = d
              this.owner[at] = part + 1
            }
          }
        }
      }
    })
  }

  private index(p: Vector3): number {
    const [nx, ny, nz] = this.n
    const c = (v: number, low: number, n: number) => Math.min(n - 1, Math.max(0, Math.round((v - low) / this.cell)))
    return (c(p.y, this.low.y, ny) * nz + c(p.z, this.low.z, nz)) * nx + c(p.x, this.low.x, nx)
  }

  private spot(at: number): Vector3 {
    const [nx, , nz] = this.n
    return new Vector3(at % nx, Math.floor(at / (nx * nz)), Math.floor(at / nx) % nz).multiplyScalar(this.cell).add(this.low)
  }

  /** Part whose surface is next to this spot. */
  near(p: Vector3): number | null {
    const k = this.owner[this.index(p)]
    return k ? this.solids[k - 1].uid : null
  }

  /** What a mm costs here: through a part is possible but dear, so there is always a way. */
  private price(at: number, r: number): number {
    const gap = this.gap[at]
    return gap < r + 1.5 ? 40 : gap < r + 5 ? 1.6 : 1
  }

  private priceOf(a: Vector3, b: Vector3, r: number): number {
    const long = a.distanceTo(b)
    const steps = Math.max(1, Math.ceil(long / (this.cell / 2)))
    const v = new Vector3()
    let sum = 0
    for (let i = 0; i <= steps; i++) {
      v.lerpVectors(a, b, i / steps)
      sum += v.y < r ? 40 : this.price(this.index(v), r)
    }
    return (sum / (steps + 1)) * long
  }

  /** Corners of the cheapest way from a to b, both included. */
  find(a: Vector3, b: Vector3, r: number): Vector3[] {
    const [nx, ny, nz] = this.n
    const [start, goal] = [this.index(a), this.index(b)]
    if (start === goal) return [a, b]
    if (++this.turn > 65000) {
      this.round.fill(0)
      this.turn = 1
    }
    const { cost, from, round, turn, cell } = this
    const [gx, gy, gz] = [goal % nx, Math.floor(goal / (nx * nz)), Math.floor(goal / nx) % nz]
    const floor = Math.ceil((r + 0.3) / cell)
    const heap = new Heap()
    cost[start] = 0
    from[start] = -1
    round[start] = turn
    heap.push(start, 0)
    while (heap.size) {
      const at = heap.pop()
      if (at === goal) break
      const [x, y, z] = [at % nx, Math.floor(at / (nx * nz)), Math.floor(at / nx) % nz]
      for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const [cx, cy, cz] = [x + dx, y + dy, z + dz]
        if ((!dx && !dy && !dz) || cx < 0 || cz < 0 || cy < 0 || cx >= nx || cy >= ny || cz >= nz) continue
        const to = (cy * nz + cz) * nx + cx
        const g = Math.fround(cost[at] + Math.sqrt(dx * dx + dy * dy + dz * dz) * cell * (cy < floor ? 40 : this.price(to, r))) // as the array keeps it, or a cell would look cheaper for ever
        if (round[to] === turn && cost[to] <= g) continue
        round[to] = turn
        cost[to] = g
        from[to] = at
        heap.push(to, g + Math.hypot(cx - gx, cy - gy, cz - gz) * cell * HURRY)
      }
    }
    const way: Vector3[] = []
    for (let at = goal; at !== -1; at = from[at]) way.push(this.spot(at))
    way.reverse()
    way[0] = a.clone()
    way[way.length - 1] = b.clone()
    // pull it tight: skip every corner that is not needed
    const price = [0]
    for (let i = 1; i < way.length; i++) price.push(price[i - 1] + this.priceOf(way[i - 1], way[i], r))
    const out = [way[0]]
    for (let i = 0; i < way.length - 1; ) {
      let k = way.length - 1
      while (k > i + 1 && this.priceOf(way[i], way[k], r) > (price[k] - price[i]) * 1.001) k--
      out.push(way[k])
      i = k
    }
    return out
  }

  /** How often a line of points goes through a surface or under the floor; `skip` mm at both ends are left out (the plugs). */
  pierced(points: Vector3[], r: number, skip: number): number {
    const along = [0]
    for (let i = 1; i < points.length; i++) along.push(along[i - 1] + points[i].distanceTo(points[i - 1]))
    const long = along[points.length - 1]
    let count = 0
    for (let i = 1; i < points.length; i++) {
      if (along[i - 1] < skip || long - along[i] < skip) continue
      const [a, b] = [points[i - 1], points[i]]
      if (Math.min(a.y, b.y) < r * 0.6) count++
      const room = this.cell + GRAIN
      if (this.gap[this.index(a)] > room && this.gap[this.index(b)] > room) continue
      for (const s of this.solids) if (s.p.distanceTo(a) < s.radius + 20 && crosses(s, a, b)) count++
    }
    return count
  }
}

function crosses({ p, q, tris: t }: Solid, a: Vector3, b: Vector3): boolean {
  const back = q.clone().invert()
  const o = a.clone().sub(p).applyQuaternion(back)
  const d = b.clone().sub(p).applyQuaternion(back).sub(o)
  const low = [Math.min(o.x, o.x + d.x), Math.min(o.y, o.y + d.y), Math.min(o.z, o.z + d.z)]
  const high = [Math.max(o.x, o.x + d.x), Math.max(o.y, o.y + d.y), Math.max(o.z, o.z + d.z)]
  for (let i = 0; i < t.length; i += 9) {
    let off = false
    for (let k = 0; k < 3 && !off; k++) {
      const [x, y, z] = [t[i + k], t[i + 3 + k], t[i + 6 + k]]
      off = (x < low[k] && y < low[k] && z < low[k]) || (x > high[k] && y > high[k] && z > high[k])
    }
    if (off) continue
    // Möller–Trumbore
    const [e1x, e1y, e1z] = [t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]]
    const [e2x, e2y, e2z] = [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]]
    const [hx, hy, hz] = [d.y * e2z - d.z * e2y, d.z * e2x - d.x * e2z, d.x * e2y - d.y * e2x]
    const det = e1x * hx + e1y * hy + e1z * hz
    if (Math.abs(det) < 1e-9) continue
    const [sx, sy, sz] = [o.x - t[i], o.y - t[i + 1], o.z - t[i + 2]]
    const u = (sx * hx + sy * hy + sz * hz) / det
    if (u < 0 || u > 1) continue
    const [qx, qy, qz] = [sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x]
    const v = (d.x * qx + d.y * qy + d.z * qz) / det
    if (v < 0 || u + v > 1) continue
    const w = (e2x * qx + e2y * qy + e2z * qz) / det
    if (w >= 0 && w <= 1) return true
  }
  return false
}

/** Points on both sides of every corner, so that the curve through them stays on the way. */
export function hugCorners(way: Vector3[], mm: number): Vector3[] {
  return way.flatMap((p, i) => {
    if (!i || i === way.length - 1) return [p]
    const beside = (to: Vector3) => p.clone().lerp(to, Math.min(0.4, mm / Math.max(1e-6, p.distanceTo(to))))
    return [beside(way[i - 1]), p, beside(way[i + 1])]
  })
}

class Heap {
  private ids: number[] = []
  private keys: number[] = []
  get size() {
    return this.ids.length
  }
  push(id: number, key: number) {
    const { ids, keys } = this
    let i = ids.length
    ids.push(id)
    keys.push(key)
    while (i) {
      const up = (i - 1) >> 1
      if (keys[up] <= key) break
      ids[i] = ids[up]
      keys[i] = keys[up]
      i = up
    }
    ids[i] = id
    keys[i] = key
  }
  pop(): number {
    const { ids, keys } = this
    const top = ids[0]
    const id = ids.pop()!
    const key = keys.pop()!
    const n = ids.length
    if (!n) return top
    let i = 0
    for (;;) {
      let k = i * 2 + 1
      if (k >= n) break
      if (k + 1 < n && keys[k + 1] < keys[k]) k++
      if (keys[k] >= key) break
      ids[i] = ids[k]
      keys[i] = keys[k]
      i = k
    }
    ids[i] = id
    keys[i] = key
    return top
  }
}
