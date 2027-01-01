// lib/vex/lines.ts — cables and air tubes: which plugs a part has, what may be joined, where the line runs, how long it is. Pure maths.
// A line is a placed part with `on` = the two parts, `at` = the plug on each, `via` = points it is led over.
// New cable = one row in LINES · new device = one row in PLUGS (measured in the GLB, part space, mm).

import { CatmullRomCurve3, Quaternion, Vector3 } from 'three'
import { tr } from '@/lib/i18n'

export type PlugKind = 'smart' | 'power' | 'three' | 'air'
type V3 = [number, number, number]

export interface Plug {
  kind: PlugKind
  /** middle of the opening */
  p: V3
  /** the way the plug comes out */
  n: V3
  label: string
  /** the side that hands out ports (brain, expander): one end of a cable has to be one */
  hub?: boolean
}

export interface LineSpec {
  kind: PlugKind
  /** what people call it */
  label: string
  /** outside, mm */
  thick: number
  color: string
  /** plug body, mm: across, thick, long */
  head: V3
  headColor: string
  /** lengths sold, mm; empty = cut to length */
  stock: number[]
}

export const LINES: Record<string, LineSpec> = {
  'v5_smart-cable': { kind: 'smart', label: tr('สาย Smart Cable'), thick: 3.6, color: '#2b2d31', head: [6.6, 4, 7], headColor: '#d9dde2', stock: [200, 300, 600, 900, 1200, 1500] },
  'v5_three-wire-cable': { kind: 'three', label: tr('สาย 3-Wire'), thick: 2.8, color: '#8a8f98', head: [7.6, 2.6, 9], headColor: '#2b2d31', stock: [] },
  'v5_battery-cable': { kind: 'power', label: tr('สายแบตเตอรี่'), thick: 6, color: '#1f2124', head: [22, 5.6, 9], headColor: '#2b2d31', stock: [] },
  'v5_air-tube': { kind: 'air', label: tr('สายลม 4 มม.'), thick: 4, color: '#3f6fd1', head: [0, 0, 0], headColor: '#3f6fd1', stock: [] },
}
/** A cable is not pulled tight: it may bend and move a little */
const SLACK = 15
/** It leaves the plug straight for this long */
const STUB = 12
export const MAX_VIA = 12

const plug = (kind: PlugKind, p: V3, n: V3, label: string, hub = false): Plug => ({ kind, p, n, label, ...(hub && { hub }) })
const smart = (p: V3, n: V3) => [plug('smart', p, n, tr('พอร์ต'))]
const air = (p: V3, n: V3, label = tr('ช่องเสียบสายลม')) => plug('air', p, n, label)

/** Brain, screen up, its button on the right: 1–10 along the far side, 11–20 along the near side, 21 on the right end. */
const BRAIN_X = [-47.8, -39, -30.2, -21.5, -12.7, -0.2, 8.6, 17.4, 26.3, 35.3]
const brain: Plug[] = [
  ...BRAIN_X.map((x, i) => plug('smart', [x, 43.3, 10.3], [0, 0.5, 0.866], tr('พอร์ต {0}', i + 1), true)),
  ...BRAIN_X.map((x, i) => plug('smart', [x, -43.3, 10.3], [0, -0.5, 0.866], tr('พอร์ต {0}', i + 11), true)),
  plug('smart', [69, 29.5, 0.5], [1, 0, 0], tr('พอร์ต 21'), true),
  ...Array.from('ABCDEFGH', (c, i) => plug('three', [-69.9, 17.8 - i * 5.08, 0], [-1, 0, 0], tr('ช่อง {0}', c), true)),
  plug('power', [69, -22, -0.8], [1, 0, 0], tr('ช่องแบตเตอรี่'), true),
]

const PLUGS: Record<string, Plug[]> = {
  'v5_276-4810': brain,
  'v5_276-4811': [plug('power', [-81, 5.7, 3], [-1, 0, 0], tr('ช่องจ่ายไฟ'))],
  'v5_276-4840': smart([28.6, 19.5, -2.5], [1, 0, 0]),
  'v5_276-4840-v2': smart([28.6, 19.5, -2.5], [1, 0, 0]),
  'v5_276-4840-v3': smart([28.6, 19.5, -2.5], [1, 0, 0]),
  'v5_276-4842': smart([28.5, 20, 0], [1, 0, 0]),
  'v5_276-4831': smart([42.2, -3.5, 0], [1, 0, 0]),
  'v5_276-4852': smart([0, -11.2, 0.5], [0, -1, 0]),
  'v5_276-7043': smart([0, 11.2, 0.2], [0, 1, 0]),
  'v5_276-4855': smart([0, -19.7, 1.8], [0, -1, 0]),
  'v5_276-6050': smart([33.3, 0, 1.2], [1, 0, 0]),
  'v5_276-7405': smart([19, -8.8, -1.8], [1, 0, 0]),
  'v5_276-4850': smart([-3.2, -27.5, -2.7], [0, -1, 0]),
  'v5_276-5299': [plug('smart', [-4.8, -38.1, 1.3], [0, -1, 0], tr('พอร์ต')), ...Array.from('ABCDEFGH', (c, i) => plug('three', [-8.9 + i * 2.54, 38.1, 0], [0, 1, 0], tr('ช่อง {0}', c), true))],
  'v5_276-4858': [plug('three', [-12.5, -1, -4.5], [-1, 0, 0], tr('สายสวิตช์'))],
  'v5_276-2156': [plug('three', [4.5, -25.2, -3], [0, -1, 0], tr('ช่อง 1')), plug('three', [10.7, -25.2, -3], [0, -1, 0], tr('ช่อง 2'))],
  // the driver cable of the valve ends in two small sockets; it is one line here
  'v5_276-8750-v10': [plug('three', [0, -8.8, 10.3], [0, 0, 1], tr('ช่องไฟของวาล์ว'))],
  // push-in fittings: only these take a tube
  'v5_276-8750': [air([0, 11, 0], [0, 1, 0])],
  'v5_-old-cylinder-fitting-kq2s04-m5-': [air([0, 9.35, 0], [0, 1, 0])],
  'v5_276-8750-v2': [air([0, 8.45, 11.64], [0, 0, 1])],
  'v5_276-8750-v3': [air([-12.6, -1.9, 0], [-1, 0, 0])],
  'v5_275-0276or275-0277': [air([-11, -3.2, 0], [-1, 0, 0])],
  'v5_276-8750-v4': [air([0, 12.1, 0], [0, 1, 0], tr('ช่องกลาง')), air([18.7, -6.54, 0], [1, 0, 0], tr('ช่องข้าง 1')), air([-18.7, -6.54, 0], [-1, 0, 0], tr('ช่องข้าง 2'))],
  'v5_276-8750-v7': [air([-23.2, 0, -9.1], [-1, 0, 0], tr('ช่อง 1')), air([23.2, 0, -9.1], [1, 0, 0], tr('ช่อง 2'))],
}
/** Threaded holes where a fitting has to go first */
const NEEDS_FITTING = /Pneumatic Cylinder|Solenoid|Reservoir|Pressure Regulator$/

export const plugsOf = (id: string): Plug[] => PLUGS[id] ?? []
export const plugsFor = (line: string, id: string) => plugsOf(id).map((plug, index) => ({ plug, index })).filter((x) => x.plug.kind === LINES[line].kind)

/** Why a tap on this part starts nothing. */
export function noPlug(line: string, name: string): string {
  const { kind, label } = LINES[line]
  if (kind === 'air' && NEEDS_FITTING.test(name)) return tr('ใส่ข้อต่อสายลม (Straight หรือ Elbow Fitting) ที่รูของชิ้นนี้ก่อน')
  return tr('ชิ้นนี้ไม่มีช่องเสียบ{0}ที่ว่าง', label)
}

/** Can these two ends be joined? Returns the reason when not. */
export function cannotJoin(line: string, a: { id: string; uid: number; plug: Plug }, b: { id: string; uid: number; plug: Plug }): string | null {
  if (a.uid === b.uid) return tr('ปลายสายสองข้างอยู่ชิ้นเดียวกัน')
  if (LINES[line].kind === 'air') return null
  if (!!a.plug.hub === !!b.plug.hub) return a.plug.hub ? tr('ปลายอีกข้างต้องเป็นมอเตอร์ เซนเซอร์ หรืออุปกรณ์') : LINES[line].kind === 'smart' ? tr('สายนี้ต้องเสียบเข้า Brain ข้างหนึ่ง') : tr('สายนี้ต้องเสียบเข้า Brain หรือ 3-Wire Expander ข้างหนึ่ง')
  return null
}

export interface LineEnd {
  p: Vector3
  n: Vector3
}
export const plugAt = (plug: Plug, p: Vector3, q: Quaternion): LineEnd => ({ p: new Vector3(...plug.p).applyQuaternion(q).add(p), n: new Vector3(...plug.n).applyQuaternion(q) })

/** Room between a line and the part it goes around, mm */
const CLEAR = 5

/**
 * A plug can face away from where its line goes (motor port on the far side): the line has to go around that part, not through it.
 * Returns the corners it passes, world, from the plug on. `half` = half of the part's box, `p`/`q` = where the part is.
 */
export function aroundOwn(plug: Plug, half: V3, p: Vector3, q: Quaternion, target: Vector3): Vector3[] {
  const from = new Vector3(...plug.p)
  const n = new Vector3(...plug.n)
  const goal = target.clone().sub(p).applyQuaternion(q.clone().invert())
  if (goal.clone().sub(from).dot(n) > 0) return []
  const start = from.clone().addScaledVector(n, STUB)
  let best: { cost: number; points: Vector3[] } | null = null
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [1, -1]) {
      const side = new Vector3().setComponent(axis, sign)
      const lean = side.dot(n)
      if (lean > 0.7 || lean < -0.1) continue
      const edge = start.clone().setComponent(axis, sign * (half[axis] + CLEAR))
      const points = [edge]
      // not past that side yet: along it to the far edge first
      if (goal.getComponent(axis) * sign < half[axis]) points.push(edge.clone().addScaledVector(n, -Math.max(0, edge.dot(n) + Math.abs(n.x) * half[0] + Math.abs(n.y) * half[1] + Math.abs(n.z) * half[2])))
      const world = points.map((v) => v.applyQuaternion(q).add(p))
      if (world.some((v) => v.y < 1)) continue // under the floor
      const cost = [...world, target].reduce((sum, v, i, all) => sum + (i ? v.distanceTo(all[i - 1]) : v.distanceTo(from.clone().applyQuaternion(q).add(p))), 0)
      if (!best || cost < best.cost) best = { cost, points: world }
    }
  }
  return best?.points ?? []
}

/** Straight piece of a line at each plug, mm */
export const stubOf = (line: LineSpec) => line.head[2] * 0.6 + STUB

/** The way of a line through space, from opening to opening. */
export function linePath(a: LineEnd, b: LineEnd, via: Vector3[], head: number): { curve: CatmullRomCurve3; length: number } {
  const out = (e: LineEnd, mm: number) => e.p.clone().addScaledVector(e.n, mm)
  // close together: shorter straight ends, or the line would double back
  const reach = a.p.distanceTo(via[0] ?? b.p)
  const back = b.p.distanceTo(via[via.length - 1] ?? a.p)
  const stub = (room: number) => head + Math.min(STUB, Math.max(2, room / 4))
  const points = [out(a, 0), out(a, stub(reach)), ...via.map((v) => v.clone()), out(b, stub(back)), out(b, 0)]
  const clean = points.filter((p, i) => !i || p.distanceTo(points[i - 1]) > 0.5)
  if (clean.length < 2) clean.push(clean[0].clone().addScaledVector(a.n, 1))
  const curve = new CatmullRomCurve3(clean, false, 'centripetal')
  curve.arcLengthDivisions = 240
  return { curve, length: curve.getLength() }
}

/** Length to buy or cut: a ready-made one that is long enough, or null = longer than any sold / cut it. */
export function stockLength(line: string, length: number): { need: number; stock: number | null } {
  const need = Math.ceil((length + SLACK) / 5) * 5
  return { need, stock: LINES[line].stock.find((s) => s >= need) ?? null }
}
