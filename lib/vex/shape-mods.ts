// lib/vex/shape-mods.ts — one part cut to length, bent or stretched. Pure maths, no scene.
// A changed part is its own part id:  <base id>__<change>_<change>…  so saving, matching and lists work as for any other part.
//   s<x>-<y>-<z>            size, per mille of the original
//   c<axis>-<from>-<to>     what is left, tenths of a mm from the low end of that axis (after stretching)
//   b<at>-<deg>-<turn>      bent at that place of the long axis (same measure, on the uncut part), deg = 180 + angle, turn = axis it turns about
// Aluminium and steel of V5 may be cut and bent, IQ and GO plastic never; of our own parts only sheets and long profiles (owner 1 Jan 2027: a wheel cannot be cut).

import { Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three'
import type { VexPart } from './parts'
import type { Tris } from './shape'
import type { Joint } from './snap'
import { tr } from '@/lib/i18n'

type Axis = 0 | 1 | 2
export interface Bend {
  /** mm from the low end of the long axis */
  at: number
  deg: number
  turn: Axis
}
export interface Mods {
  scale: [number, number, number]
  /** mm from the low end, per axis; missing = whole */
  cut: Partial<Record<Axis, [number, number]>>
  bends: Bend[]
}
const MARK = '__'
export const MAX_BENDS = 4
/** Folded further than this, the sides of a profile are notched at the fold, as one does with real metal: they would run into each other */
export const NOTCH_FROM = 30
/** Smallest piece that can be cut off */
export const MIN_PIECE = 3

export const baseOf = (id: string) => id.split(MARK)[0]
export const isChanged = (id: string) => id.includes(MARK)
export const noMods = (): Mods => ({ scale: [1, 1, 1], cut: {}, bends: [] })

export function parseMods(id: string): Mods {
  const m = noMods()
  for (const t of (id.split(MARK)[1] ?? '').split('_')) {
    const [a, b, c] = t.slice(1).split('-').map(Number)
    if (t[0] === 's') m.scale = [a / 1000, b / 1000, c / 1000]
    else if (t[0] === 'c') m.cut[a as Axis] = [b / 10, c / 10]
    else if (t[0] === 'b') m.bends.push({ at: a / 10, deg: b - 180, turn: c as Axis })
  }
  return m
}

export function modsId(base: string, m: Mods): string {
  const n = (v: number, by: number) => Math.round(v * by)
  const t: string[] = []
  if (m.scale.some((s) => n(s, 1000) !== 1000)) t.push(`s${m.scale.map((s) => n(s, 1000)).join('-')}`)
  for (const a of [0, 1, 2] as Axis[]) if (m.cut[a]) t.push(`c${a}-${n(m.cut[a]![0], 10)}-${n(m.cut[a]![1], 10)}`)
  for (const b of [...m.bends].sort((x, y) => x.at - y.at)) if (Math.round(b.deg)) t.push(`b${n(b.at, 10)}-${Math.round(b.deg) + 180}-${b.turn}`)
  return t.length ? `${base}${MARK}${t.join('_')}` : base
}

export interface Allowed {
  /** axes it can be cut across, long one first */
  cut: Axis[]
  /** most degrees one bend may have, 0 = cannot be bent */
  bend: number
  /** 'length' = sold in longer pieces than the model in the library */
  stretch: 'all' | 'length' | null
  /** longest it is sold (mm), for 'length' */
  max?: number
}
/** parts that are made, not stock: never sawn or folded, whatever their shape */
const WHOLE = /wheel|tyre|tire|roller|gear|sprocket|pulley|motor|batter|brain|sensor|radio|cylinder|bearing|washer|spacer|standoff|\bnut\b|screw|collar|claw|hinge|chain|belt|link|ล้อ|เฟือง|มอเตอร์|แบต|น็อต|สกรู/i
const NOTHING: Allowed = { cut: [], bend: 0, stretch: null }
/** shafts are sold longer than the one in the library (mm) */
export const LONGEST: Record<string, number> = { 'Standard Shaft': 304.8, 'High Strength Shaft': 609.6 }

/** What may be done to a part. `size` = its own box, x y z. */
export function allowedFor(part: VexPart, size: number[]): Allowed {
  const order = ([0, 1, 2] as Axis[]).sort((a, b) => size[b] - size[a])
  const thin = size[order[2]] < 4
  if (part.own) {
    const [long, next] = order.map((a) => size[a])
    const sheet = thin && long > 20
    if (WHOLE.test(part.name) || !(sheet || long >= next * 3)) return { ...NOTHING, stretch: 'all' }
    return { cut: sheet ? order.slice(0, 2) : [order[0]], bend: sheet ? 135 : 0, stretch: 'all' }
  }
  if (part.s !== 'v5') return NOTHING
  const base = part.name.split(' · ')[0]
  if (LONGEST[base]) return { cut: [order[0]], bend: 0, stretch: 'length', max: LONGEST[base] }
  if (part.c === 'gusset' && thin) return { cut: order.slice(0, 2), bend: 135, stretch: null }
  if (part.c !== 'structure') return NOTHING
  return { cut: thin ? order.slice(0, 2) : [order[0]], bend: /Slide/.test(part.name) ? 0 : thin ? 135 : 90, stretch: null }
}

// ── geometry ──
interface Frame {
  q: Quaternion
  p: Vector3
}
export interface Changed {
  meshes: Tris[]
  joints: Joint[]
  size: [number, number, number]
  /** Where the material at `s` (mm along the long axis of the uncut part) went: pose of the original's space in the new part's space. */
  frameAt: (s: number) => Frame
}
const comp = (v: Vector3, a: number) => v.getComponent(a)
/** Bend radius on the inside, about what a brake gives this metal */
const INSIDE = 2

/** Split triangles by the plane axis = at. `keep` −1 below, 1 above, 0 both sides (only adds the edge). */
function slice(t: Tris, axis: number, at: number, keep: -1 | 0 | 1, rim?: [number[], number[]][]): Tris {
  const out: number[] = []
  const mix = (a: number[], b: number[]) => {
    const f = (at - a[axis]) / (b[axis] - a[axis])
    const p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * f)
    p[axis] = at
    return p
  }
  for (let i = 0; i < t.length; i += 9) {
    const p = [0, 1, 2].map((j) => [t[i + j * 3], t[i + j * 3 + 1], t[i + j * 3 + 2]])
    const side = p.map((v) => (Math.abs(v[axis] - at) < 1e-4 ? 0 : v[axis] < at ? -1 : 1))
    const low = side.includes(-1)
    const high = side.includes(1)
    if (!low || !high) {
      const mine = low ? -1 : 1
      if (!keep || mine === keep) out.push(...p.flat())
      // an edge that already lies in the plane closes the ring too
      if (rim && keep && mine === keep) {
        const on = [0, 1, 2].filter((j) => !side[j])
        if (on.length === 2) rim.push(on[1] - on[0] === 1 ? [p[on[0]], p[on[1]]] : [p[on[1]], p[on[0]]])
      }
      continue
    }
    for (const s of [-1, 1] as const) {
      if (keep && s !== keep) continue
      const poly: number[][] = []
      const cut: number[][] = []
      for (let j = 0; j < 3; j++) {
        const k = (j + 1) % 3
        if (side[j] === s || !side[j]) poly.push(p[j])
        if (!side[j]) cut.push(p[j])
        if (side[j] * side[k] < 0) {
          const m = mix(p[j], p[k])
          poly.push(m)
          cut.push(m)
        }
      }
      for (let j = 1; j + 1 < poly.length; j++) out.push(...poly[0], ...poly[j], ...poly[j + 1])
      if (rim && cut.length === 2) rim.push([cut[0], cut[1]])
    }
  }
  return new Float32Array(out)
}

/** Lid over the open end left by a cut. */
function lid(rim: [number[], number[]][], axis: number, facing: 1 | -1): number[] {
  const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
  const key = (p: number[]) => `${Math.round(p[u] * 200)},${Math.round(p[v] * 200)}`
  const next = new Map<string, number[][]>()
  const link = (a: number[], b: number[]) => {
    const k = key(a)
    const l = next.get(k)
    if (l) l.push(b)
    else next.set(k, [b])
  }
  const seen = new Set<string>()
  for (const [a, b] of rim) {
    const ka = key(a), kb = key(b)
    if (ka === kb || seen.has(`${ka}|${kb}`) || seen.has(`${kb}|${ka}`)) continue
    seen.add(`${ka}|${kb}`)
    link(a, b)
    link(b, a)
  }
  const loops: Vector2[][] = []
  for (const start of Array.from(next.keys())) {
    let at = start
    const loop: Vector2[] = []
    for (;;) {
      const to = next.get(at)?.pop()
      if (!to) break
      const k = key(to)
      const back = next.get(k)
      const i = back?.findIndex((p) => key(p) === at) ?? -1
      if (i >= 0) back!.splice(i, 1)
      loop.push(new Vector2(to[u], to[v]))
      at = k
      if (at === start) break
    }
    if (loop.length >= 3 && at === start) loops.push(loop)
  }
  const inside = (p: Vector2, l: Vector2[]) => {
    let hit = false
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i].y > p.y !== l[j].y > p.y && p.x < ((l[j].x - l[i].x) * (p.y - l[i].y)) / (l[j].y - l[i].y) + l[i].x) hit = !hit
    return hit
  }
  const depth = loops.map((l, i) => loops.filter((o, j) => j !== i && inside(l[0], o)).length)
  const at = rim[0]?.[0][axis] ?? 0
  const out: number[] = []
  loops.forEach((outer, i) => {
    if (depth[i] % 2) return
    const holes = loops.filter((l, j) => depth[j] === depth[i] + 1 && inside(l[0], outer))
    const ring = ShapeUtils.area(outer) < 0 ? [...outer].reverse() : outer
    const cuts = holes.map((h) => (ShapeUtils.area(h) > 0 ? [...h].reverse() : h))
    const all = [ring, ...cuts].flat()
    for (const f of ShapeUtils.triangulateShape(ring, cuts)) {
      for (const j of facing > 0 ? f : [f[0], f[2], f[1]]) {
        const p = [0, 0, 0]
        p[axis] = at
        p[u] = all[j].x
        p[v] = all[j].y
        out.push(...p)
      }
    }
  })
  return out
}

const unit = (a: number) => new Vector3(a === 0 ? 1 : 0, a === 1 ? 1 : 0, a === 2 ? 1 : 0)

/** Height (along `n`) of the sheet itself: the face with the most area, so a channel folds along its web. */
function sheetAt(meshes: Tris[], n: number, outside = 0): number {
  const sums = new Map<number, number>()
  let low = Infinity, high = -Infinity
  for (const t of meshes) for (let i = 0; i < t.length; i += 9) {
    for (let j = 0; j < 9; j += 3) { low = Math.min(low, t[i + j + n]); high = Math.max(high, t[i + j + n]) }
    if (Math.abs(t[i + n] - t[i + 3 + n]) > 0.01 || Math.abs(t[i + n] - t[i + 6 + n]) > 0.01) continue
    const [u, v] = [(n + 1) % 3, (n + 2) % 3]
    const a = Math.abs((t[i + 3 + u] - t[i + u]) * (t[i + 6 + v] - t[i + v]) - (t[i + 6 + u] - t[i + u]) * (t[i + 3 + v] - t[i + v]))
    const k = Math.round(t[i + n] * 10)
    sums.set(k, (sums.get(k) ?? 0) + a)
  }
  if (high - low < 4) return (low + high) / 2
  if (outside) {
    // two sides alike (folding a channel the other way): the outer one stays whole, the rest is notched
    const big = Math.max(...Array.from(sums.values()))
    const faces = Array.from(sums).filter(([, a]) => a > big * 0.6).map(([k]) => k / 10)
    const edge = outside > 0 ? Math.min(...faces) : Math.max(...faces)
    const pair = faces.filter((f) => Math.abs(f - edge) < 3)
    return pair.reduce((a, b) => a + b, 0) / pair.length
  }
  const top = Array.from(sums).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k / 10)
  return top.length === 2 && Math.abs(top[0] - top[1]) < 3 ? (top[0] + top[1]) / 2 : top[0] ?? (low + high) / 2
}

export function applyMods(meshes: Tris[], joints: Joint[], size: number[], mods: Mods): Changed {
  const long = ([0, 1, 2] as Axis[]).reduce((a, b) => (size[b] > size[a] + 1e-6 ? b : a), 0 as Axis)
  let list = meshes
  let js = joints.map((j) => ({ ...j, p: j.p.clone(), n: j.n.clone(), u: j.u.clone() }))
  const full = size.map((s, k) => s * mods.scale[k])
  // 1. stretch
  if (mods.scale.some((s) => s !== 1)) {
    list = list.map((t) => t.map((v, i) => v * mods.scale[i % 3]))
    js = js.flatMap((j) => {
      const across = [0, 1, 2].filter((k) => Math.abs(comp(j.n, k)) < 0.9).map((k) => mods.scale[k])
      const [lo, hi] = [Math.min(...across), Math.max(...across)]
      if (hi / lo > 1.08) return [] // an oval hole holds nothing
      const along = Math.hypot(...[0, 1, 2].map((k) => comp(j.n, k) * mods.scale[k]))
      return [{ ...j, p: j.p.multiply(new Vector3(...mods.scale)), r: j.k === 6 ? j.r : (j.r * (lo + hi)) / 2, o: j.o * along, l: j.l * along }]
    })
  }
  // 2. cut
  for (const a of [0, 1, 2] as Axis[]) {
    const c = mods.cut[a]
    if (!c) continue
    const low = -full[a] / 2
    const [from, to] = [low + Math.max(0, c[0]), low + Math.min(full[a], c[1])]
    for (const [at, keep] of [[from, 1], [to, -1]] as const) {
      if (keep > 0 ? at <= low + 0.05 : at >= -low - 0.05) continue
      const rim: [number[], number[]][] = []
      list = list.map((t) => slice(t, a, at, keep, rim))
      const cap = lid(rim, a, keep > 0 ? -1 : 1)
      if (cap.length) list[0] = new Float32Array([...Array.from(list[0]), ...cap])
    }
    js = js.flatMap((j) => {
      const x = comp(j.p, a)
      if (j.k === 3 && Math.abs(comp(j.n, a)) > 0.9) {
        const lo = Math.max(from, x - j.l / 2), hi = Math.min(to, x + j.l / 2)
        return hi - lo < 1 ? [] : [{ ...j, p: j.p.setComponent(a, (lo + hi) / 2), l: hi - lo }]
      }
      const room = Math.abs(comp(j.n, a)) > 0.9 ? 0 : j.r * 0.9 // half a hole is no hole
      // at an end that was not cut everything stays
      return (from > low + 0.05 && x - room < from) || (to < -low - 0.05 && x + room > to) ? [] : [j]
    })
  }
  // 3. bend, from the low end up: what lies below a bend stays where it is
  const origin = -full[long] / 2
  const [from, to] = mods.cut[long] ?? [0, full[long]]
  const bends = mods.bends.filter((b) => b.at > from + 1 && b.at < to - 1 && b.turn !== long).sort((x, y) => x.at - y.at).slice(0, MAX_BENDS)
  const steps = bends.map((b) => {
    const n = (3 - long - b.turn) as Axis
    const thick = Math.min(full[n], 3)
    const rad = (b.deg * Math.PI) / 180
    const r = INSIDE + thick / 2
    const arc = Math.max(0.2, Math.abs(rad) * r)
    // turning by +rad about `turn` moves the long axis towards ±n
    const dir = unit(long).applyAxisAngle(unit(b.turn), Math.PI / 2)
    const towards = Math.sign(comp(dir, n)) * Math.sign(rad)
    const notch = full[n] >= 4 && Math.abs(b.deg) > NOTCH_FROM
    const h = sheetAt(list, n, notch ? towards : 0)
    return { ...b, n, h, rad, r, arc, towards, notch, lo: origin + b.at - arc / 2, hi: origin + b.at + arc / 2 }
  })
  for (const s of steps) {
    if (!s.notch) continue
    // what stands off the sheet by more than its thickness is opened at the fold: a V on the inside, a slit on the outside
    const SHEET = 1.4
    for (const way of [1, -1] as const) {
      const k = way === s.towards ? Math.tan(Math.abs(s.rad) / 2) : 0
      const wall = s.h + way * SHEET
      const lean = (t: Tris, by: number) => {
        const out = new Float32Array(t)
        for (let i = 0; i < t.length; i += 3) out[i + long] += by * (t[i + s.n] - s.h) * way
        return out
      }
      const caps: number[] = []
      list = list.map((t) => {
        const flat = slice(t, s.n, wall, way > 0 ? -1 : 1)
        const side = slice(t, s.n, wall, way)
        if (!side.length) return flat
        const halves = ([-1, 1] as const).map((half) => {
          const rim: [number[], number[]][] = []
          const cut = slice(lean(side, -half * k), long, half < 0 ? s.lo : s.hi, half, rim)
          caps.push(...lean(new Float32Array(lid(rim, long, half < 0 ? 1 : -1)), half * k))
          return lean(cut, half * k)
        })
        return new Float32Array([...Array.from(flat), ...halves.flatMap((x) => Array.from(x))])
      })
      if (caps.length) list[0] = new Float32Array([...Array.from(list[0]), ...caps])
      js = js.filter((j) => {
        const t = (comp(j.p, s.n) - s.h) * way
        const x = comp(j.p, long)
        return t < SHEET || x < s.lo - k * t - j.r * 0.5 || x > s.hi + k * t + j.r * 0.5
      })
    }
  }
  for (const s of steps) {
    const cuts = Math.max(2, Math.ceil(Math.abs(s.deg) / 9))
    for (let i = 0; i <= cuts; i++) list = list.map((t) => slice(t, long, s.lo + ((s.hi - s.lo) * i) / cuts, 0))
  }
  /** a point of the flat part → where the bends put it, and the turn there */
  const fold = (p: Vector3, q?: Quaternion) => {
    const x = comp(p, long)
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i]
      if (x <= s.lo) continue
      const part = Math.min(1, (x - s.lo) / (s.hi - s.lo))
      const turn = new Quaternion().setFromAxisAngle(unit(s.turn), s.rad * part)
      // centre of the arc: beside the sheet, on the side it folds to
      const c = new Vector3()
      c.setComponent(long, s.lo).setComponent(s.n, s.h + s.towards * s.r)
      const over = part < 1 ? 0 : comp(p, long) - s.hi // measured where earlier folds put it
      const d = p.clone().sub(c)
      d.setComponent(long, over)
      d.setComponent(s.turn, 0)
      const height = comp(d, s.n)
      if (s.towards * height > -0.3) d.setComponent(s.n, -0.3 * s.towards) // a side on the inside of the fold is crushed, not turned inside out
      const w = comp(p, s.turn)
      const low = comp(p, s.n) - s.h
      if (part >= 1) d.setComponent(s.n, low - s.towards * s.r)
      p.copy(d.applyQuaternion(turn).add(c)).setComponent(s.turn, w)
      q?.premultiply(turn)
    }
    return p
  }
  if (steps.length) {
    const v = new Vector3()
    list = list.map((t) => {
      const out = new Float32Array(t.length)
      for (let i = 0; i < t.length; i += 3) fold(v.fromArray(t, i)).toArray(out, i)
      return out
    })
    js = js.flatMap((j) => {
      const x = comp(j.p, long)
      if (steps.some((s) => x > s.lo - 1 && x < s.hi + 1)) return []
      const q = new Quaternion()
      const p = fold(j.p.clone(), q)
      return [{ ...j, p, n: j.n.applyQuaternion(q), u: j.u.applyQuaternion(q) }]
    })
  }
  // 4. centre it
  const lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity)
  const v = new Vector3()
  for (const t of list) for (let i = 0; i < t.length; i += 3) { v.fromArray(t, i); lo.min(v); hi.max(v) }
  const mid = lo.clone().add(hi).divideScalar(2)
  for (const t of list) for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) t[i + k] -= comp(mid, k)
  js.forEach((j) => j.p.sub(mid))
  return {
    meshes: list, joints: js, size: hi.sub(lo).toArray() as [number, number, number],
    frameAt: (s) => {
      const q = new Quaternion()
      const at = new Vector3().setComponent(long, origin + s)
      const p = fold(at.clone(), q)
      return { q, p: p.sub(at.applyQuaternion(q)).sub(mid) }
    },
  }
}

/** Pose for a changed part so that the material at `s` stays where it is in the model. */
export function keepPlace(old: { p: Vector3; q: Quaternion }, before: Frame, after: Frame) {
  const m = (f: Frame) => new Matrix4().compose(f.p, f.q, new Vector3(1, 1, 1))
  const w = m(old).multiply(m(before)).multiply(m(after).invert())
  const p = new Vector3(), q = new Quaternion()
  w.decompose(p, q, new Vector3())
  return { p, q: q.normalize() }
}

const mm = (v: number) => `${Math.round(v * 10) / 10}`
/** "ตัดเหลือ 127 มม. · งอ 90°" */
export function modsText(part: VexPart, m: Mods): string {
  const cuts = Object.values(m.cut).map((c) => mm(c![1] - c![0]))
  const longer = m.scale.find((s) => s !== 1)
  return [
    longer && (part.own ? tr('ปรับขนาด {0} มม.', part.dim.map((d, a) => mm(d * m.scale[a])).join('×')) : !cuts.length && tr('ยาว {0} มม.', mm(part.dim[0] * longer))),
    cuts.length > 0 && tr('ตัดเหลือ {0} มม.', cuts.join('×')),
    m.bends.length > 0 && tr('งอ {0}', m.bends.map((b) => `${Math.abs(b.deg)}°`).join(', ')),
  ].filter(Boolean).join(' · ')
}

/** The catalogue by id, changed parts included: they are made from their base part when asked for. */
export class PartMap extends Map<string, VexPart> {
  get(id: string): VexPart | undefined {
    const hit = super.get(id)
    if (hit || !isChanged(id)) return hit
    const base = super.get(baseOf(id))
    if (!base) return undefined
    const part: VexPart = { ...base, id, name: `${base.name} · ${modsText(base, parseMods(id))}`, sig: undefined }
    this.set(id, part)
    return part
  }
}
