// lib/vex/pneumatics.ts — air: cylinders with a rod that slides, and whether the air really gets to them. Pure maths.
// Air runs from joint to joint: a fitting screwed in (dock 4), a plug pushed in (dock 5), a tube between two push-in openings.

import type { PlugKind } from './lines'
import { isJoined, type Joint } from './snap'
import { tr } from '@/lib/i18n'

export interface CylinderSpec {
  /** how far the rod comes out, mm */
  stroke: number
  /** the rod starts here and points to -x, part space */
  shoulder: number
  /** thickness of the rod, radius */
  r: number
}
export const CYLINDERS: Record<string, CylinderSpec> = {
  'v5_276-8642': { stroke: 25, shoulder: -36.13, r: 2 },
  'v5_276-8644': { stroke: 50, shoulder: -48.63, r: 2 },
  'v5_276-8750-v8': { stroke: 75, shoulder: -61.13, r: 2 },
}
const VALVE = 'v5_276-8750-v10'
const TANKS = ['v5_276-8750-v5']
const PLUG = 'v5_276-8750-v9'

export interface AirPart {
  uid: number
  id: string
  joints: Joint[]
}
export interface AirLine {
  kind: PlugKind
  /** the two parts and the openings (world) it joins */
  a: { uid: number; id: string; p: Joint['p'] }
  b: { uid: number; id: string; p: Joint['p'] }
}
export interface AirState {
  /** cylinder */
  uid: number
  /** valve that feeds it, when everything is there */
  valve: number | null
  /** 1 = outlet A pushes the rod out, -1 = outlet B does */
  way: 1 | -1
  /** what is still missing, Thai */
  missing: string[]
  /** works, but would lose air */
  leaks: string[]
}

const isAir = (j: Joint) => j.k === 6 && Math.abs(j.r) >= 4 && Math.abs(j.r) <= 5

/** Follow the air of every cylinder. */
export function checkAir(parts: AirPart[], lines: AirLine[]): AirState[] {
  const cylinders = parts.filter((p) => CYLINDERS[p.id])
  if (!cylinders.length) return []
  const open = parts.flatMap((part) => part.joints.filter(isAir).map((joint, k) => ({ part, joint, k })))
  // which openings share their air inside the part: all of them, but for a valve and a cylinder
  const room = (o: (typeof open)[number]) => (CYLINDERS[o.part.id] ? `${o.part.uid}:${o.k}` : o.part.id === VALVE ? `${o.part.uid}:${o.k > 1 ? 'P' : 'AB'[o.k]}` : `${o.part.uid}`)
  const next = new Map<string, Set<string>>()
  const join = (a: string, b: string) => {
    for (const [x, y] of [[a, b], [b, a]]) next.set(x, (next.get(x) ?? new Set()).add(y))
  }
  const used = new Set<Joint>()
  open.forEach((x, i) => open.slice(i + 1).forEach((y) => {
    if (x.part === y.part || !isJoined(x.joint, y.joint)) return
    join(room(x), room(y))
    used.add(x.joint).add(y.joint)
  }))
  for (const l of lines) {
    if (l.kind !== 'air') continue
    const [a, b] = [l.a, l.b].map((end) => open.filter((o) => o.part.uid === end.uid && o.joint.r === -5).sort((x, y) => x.joint.p.distanceTo(end.p) - y.joint.p.distanceTo(end.p))[0])
    if (!a || !b) continue
    join(room(a), room(b))
    used.add(a.joint).add(b.joint)
  }
  const reach = (from: string) => {
    const seen = new Set([from])
    const todo = [from]
    while (todo.length) next.get(todo.pop()!)?.forEach((x) => { if (!seen.has(x)) { seen.add(x); todo.push(x) } })
    return seen
  }
  const valves = parts.filter((p) => p.id === VALVE)
  const tanks = parts.filter((p) => TANKS.includes(p.id))
  /** openings on this air that nothing is in */
  const holes = (air: Set<string>) => open.filter((o) => air.has(room(o)) && !used.has(o.joint) && o.part.id !== PLUG)

  return cylinders.map(({ uid }) => {
    const [front, rear] = [reach(`${uid}:0`), reach(`${uid}:1`)] // rod side, far side
    const missing: string[] = []
    const leaks: string[] = []
    let way: 1 | -1 = 1
    const valve = valves.find((v) => ['A', 'B'].some((x) => front.has(`${v.uid}:${x}`) || rear.has(`${v.uid}:${x}`)))
    if (!valves.length) missing.push(tr('ยังไม่มีวาล์วลม (Double Acting Solenoid)'))
    else if (!valve) missing.push(tr('ต่อสายลมจากช่อง A และ B ของวาล์วเข้ากระบอก'))
    else {
      const at = (air: Set<string>) => (air.has(`${valve.uid}:A`) ? 'A' : air.has(`${valve.uid}:B`) ? 'B' : null)
      const [f, r] = [at(front), at(rear)]
      if (!f) missing.push(tr('สายลมเส้นฝั่งก้านสูบยังไม่ถึงวาล์ว'))
      if (!r) missing.push(tr('สายลมเส้นฝั่งท้ายกระบอกยังไม่ถึงวาล์ว'))
      if (f && f === r) missing.push(tr('สายลมสองเส้นของกระบอกต่อช่องเดียวกัน ต้องแยกเป็น A กับ B'))
      way = r === 'B' ? -1 : 1
      const supply = reach(`${valve.uid}:P`)
      if (!tanks.length) missing.push(tr('ยังไม่มีถังลม (Pneumatic Reservoir)'))
      else if (!tanks.some((t) => supply.has(`${t.uid}`))) missing.push(tr('ต่อสายลมจากถังเข้าช่อง P ของวาล์ว'))
      else if (holes(supply).length) leaks.push(tr('ช่องลมเปิดอยู่ {0} ช่อง ลมจะรั่ว ใส่ข้อต่อกับปลั๊ก (4mm Fitting Plug)', holes(supply).length))
      if (!lines.some((l) => l.kind === 'three' && [l.a, l.b].some((e) => e.uid === valve.uid) && [l.a, l.b].some((e) => /276-(4810|5299)$/.test(e.id)))) missing.push(tr('เสียบสาย 3-Wire จากวาล์วเข้า Brain'))
    }
    return { uid, valve: missing.length || !valve ? null : valve.uid, way, missing, leaks }
  })
}
