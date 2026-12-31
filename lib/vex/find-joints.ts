// lib/vex/find-joints.ts — holes, pegs and axles of a mesh that is not VEX's (a part from Fusion, Onshape …) → joint rows of snap.ts.
// Same method as ~/Projects/codelab/vex-parts/source/cx.mjs + snap.mjs, which made the joints of the library: flat faces are grown from the
// triangles; a ring inside a face is a hole, or the foot of a peg when its wall goes up. Looser radii: printed holes are never exact.

import type { Family } from './snap'
import type { Tris } from './shape'

type V = [number, number, number]
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V) => Math.hypot(a[0], a[1], a[2])
const mad = (a: V, d: V, t: number): V => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]

/** More triangles than this and the search is skipped: a sculpture, not a part with holes. */
const MAX_TRIS = 120_000
const MAX_JOINTS = 400

interface Found {
  peg: boolean
  p: V
  n: V
  r: number
  sq: boolean
  l: number
}

function weld(t: Tris) {
  const P: V[] = []
  const T: V[] = []
  const grid = new Map<string, number>()
  const tol = 0.03
  const add = (p: V) => {
    const c = p.map((v) => Math.floor(v / tol))
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) {
      const h = grid.get(`${c[0] + x},${c[1] + y},${c[2] + z}`)
      if (h !== undefined && len(sub(P[h], p)) < tol) return h
    }
    P.push(p)
    grid.set(c.join(), P.length - 1)
    return P.length - 1
  }
  for (let i = 0; i < t.length; i += 9) {
    const f: V = [add([t[i], t[i + 1], t[i + 2]]), add([t[i + 3], t[i + 4], t[i + 5]]), add([t[i + 6], t[i + 7], t[i + 8]])]
    if (f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]) T.push(f)
  }
  return { P, T }
}

function rings({ P, T }: { P: V[]; T: V[] }): Found[] {
  const normal = T.map((t) => {
    const c = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]))
    const l = len(c) || 1
    return { n: [c[0] / l, c[1] / l, c[2] / l] as V, a: l / 2 }
  })
  const edges = new Map<number, number[]>()
  const key = (a: number, b: number) => (a < b ? a * P.length + b : b * P.length + a)
  T.forEach((t, i) => {
    for (let j = 0; j < 3; j++) {
      const k = key(t[j], t[(j + 1) % 3])
      const e = edges.get(k)
      if (e) e.push(i)
      else edges.set(k, [i])
    }
  })
  const face = new Int32Array(T.length).fill(-1)
  const out: Found[] = []
  let count = 0
  for (let s = 0; s < T.length; s++) {
    if (face[s] >= 0 || normal[s].a < 0.002) continue
    const n = normal[s].n
    const d0 = dot(n, P[T[s][0]])
    const todo = [s]
    const mine: number[] = []
    const id = count++
    face[s] = id
    while (todo.length) {
      const i = todo.pop()!
      mine.push(i)
      for (let j = 0; j < 3; j++) for (const o of edges.get(key(T[i][j], T[i][(j + 1) % 3]))!) {
        if (face[o] < 0 && (dot(normal[o].n, n) > 0.9985 || normal[o].a < 0.002) && T[o].every((v) => Math.abs(dot(n, P[v]) - d0) < 0.05)) {
          face[o] = id
          todo.push(o)
        }
      }
    }
    if (mine.reduce((a, i) => a + normal[i].a, 0) < 1.2) continue
    const next = new Map<number, number[]>()
    const wall = new Map<number, number>()
    for (const i of mine) for (let j = 0; j < 3; j++) {
      const a = T[i][j], b = T[i][(j + 1) % 3]
      const o = edges.get(key(a, b))!.find((x) => face[x] !== id)
      if (o === undefined) continue
      const l = next.get(a)
      if (l) l.push(b)
      else next.set(a, [b])
      wall.set(a, dot(n, P[T[o].find((v) => v !== a && v !== b)!]) - d0)
    }
    const u0 = cross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])
    const u = mad([0, 0, 0], u0, 1 / len(u0))
    const w = cross(n, u)
    while (next.size) {
      const start = next.keys().next().value as number
      const loop: number[] = []
      let a = start
      while (next.has(a)) {
        const q = next.get(a)!
        const b = q.pop()!
        if (!q.length) next.delete(a)
        loop.push(a)
        a = b
        if (a === start) break
      }
      if (loop.length < 3) continue
      let area = 0, around = 0
      let c: V = [0, 0, 0]
      const pts = loop.map((i) => P[i])
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length]
        const l = len(sub(q, p))
        around += l
        c = mad(c, mad(p, sub(q, p), 0.5), l)
        area += (dot(p, u) * dot(q, w) - dot(q, u) * dot(p, w)) / 2
      })
      if (area >= 0) continue // rings inside a face run the other way round
      c = mad([0, 0, 0], c, 1 / around)
      let r0 = Infinity, r1 = 0
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length]
        const m = Math.max(1, Math.ceil(len(sub(q, p)) / 0.25))
        for (let k = 0; k < m; k++) {
          const r = len(sub(mad(p, sub(q, p), k / m), c))
          r0 = Math.min(r0, r)
          r1 = Math.max(r1, r)
        }
      })
      if (r1 < 1 || r1 > 16 || r1 / r0 > 1.52) continue
      const sq = r1 / r0 > 1.3
      const up = loop.reduce((s, i) => s + (wall.get(i) || 0), 0) / loop.length
      out.push({ peg: up > 0, p: c, n: [...n] as V, r: sq ? r0 : (r0 + r1) / 2, sq, l: 0 })
    }
  }
  return out
}

/** Free way along a line, `max` when nothing is hit. */
function ray(P: V[], T: V[], o: V, d: V, max: number) {
  let best = max
  for (const t of T) {
    const a = P[t[0]]
    const e1 = sub(P[t[1]], a), e2 = sub(P[t[2]], a)
    const h = cross(d, e2)
    const f = dot(e1, h)
    if (Math.abs(f) < 1e-9) continue
    const s = sub(o, a)
    const x = dot(s, h) / f
    if (x < 0 || x > 1) continue
    const q = cross(s, e1)
    const y = dot(d, q) / f
    if (y < 0 || x + y > 1) continue
    const z = dot(e2, q) / f
    if (z > 1e-4 && z < best) best = z
  }
  return best
}

const FITS: Record<Family, { round: [number, number][]; square: [number, number][]; peg: [number, number] }> = {
  iq: { round: [[1.9, 2.45]], square: [[1.5, 1.9]], peg: [1.85, 2.2] },
  v5: { round: [[1.9, 2.7], [3.02, 3.5]], square: [[1.5, 1.9], [2.1, 2.5], [3.02, 3.45]], peg: [1.8, 2.3] },
}

/** Joint rows [kind, x,y,z, nx,ny,nz, r, o, l] of a mesh centred on the origin. */
export function findJoints(t: Tris, f: Family): number[][] {
  if (t.length / 9 > MAX_TRIS) return []
  const { P, T } = weld(t)
  const fit = FITS[f]
  const within = (r: number, list: [number, number][]) => list.some(([a, b]) => r > a && r < b)
  const found = rings({ P, T }).filter((c) => (c.peg ? !c.sq && within(c.r, [fit.peg]) : within(c.r, c.sq ? fit.square : fit.round)))
  const rows: number[][] = []
  const used = new Set<number>()
  const row = (k: number, c: Found, p: V, l: number) => rows.push([k, ...p, ...c.n, c.r, 0, l].map((v) => Math.round(v * 1000) / 1000))
  found.forEach((a, i) => {
    if (used.has(i) || rows.length >= MAX_JOINTS) return
    used.add(i)
    if (a.peg) {
      let l = 0
      for (const v of P) {
        const s = sub(v, a.p)
        const h = dot(s, a.n)
        if (h > l && len(mad(s, a.n, -h)) <= a.r * 1.25) l = h
      }
      if (l >= 2.5 && l < 70) row(2, a, a.p, l)
      return
    }
    // steps of one hole: the outermost ring is where a part comes to rest, the narrowest decides what fits
    let top = a, tight = a
    found.forEach((b, j) => {
      if (used.has(j) || b.peg || dot(a.n, b.n) < 0.999) return
      const s = sub(b.p, a.p)
      const h = dot(s, a.n)
      if (Math.abs(h) > 3.3 || len(mad(s, a.n, -h)) > 0.25) return
      used.add(j)
      if (dot(sub(b.p, top.p), a.n) > 0) top = b
      if (b.r < tight.r) tight = b
    })
    const depth = ray(P, T, mad(tight.p, tight.n, 0.01), [-a.n[0], -a.n[1], -a.n[2]], 200)
    if (depth >= 2.4) row(tight.sq ? 1 : 0, tight, top.p, depth >= 200 ? 0 : depth)
  })
  return rows
}
