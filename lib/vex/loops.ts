// lib/vex/loops.ts — chains and belts: which ones go on which wheels, how long they are, where they run. Pure maths.
// A loop is a placed part with `on` = the two wheels it runs over; its shape is always worked out from them.
// New chain or belt = one row in LOOPS.

import { Vector3 } from 'three'
import type { Joint } from './snap'
import { tr } from '@/lib/i18n'

export interface LoopSpec {
  kind: 'chain' | 'belt'
  /** wheels it fits, by catalogue name */
  fits: RegExp
  system: 'iq' | 'v5'
  /** chain: length of one link, mm · belt: length of the whole belt when it is not stretched */
  pitch: number
  /** across the wheel, mm */
  width: number
  /** thickness, mm */
  thick: number
}

const belt = (across: number): LoopSpec => ({ kind: 'belt', fits: /^\d+mm Pulley$/, system: 'iq', pitch: Math.PI * across, width: 2, thick: 2 })

export const LOOPS: Record<string, LoopSpec> = {
  'v5_276-2172': { kind: 'chain', fits: /Sprocket 9P/, system: 'v5', pitch: 9.74, width: 13.6, thick: 8 },
  'v5_228-4983': { kind: 'chain', fits: /Sprocket, 6P/, system: 'v5', pitch: 6.35, width: 10.6, thick: 5.4 },
  'iq_228-2500-230': { kind: 'chain', fits: /Tooth Sprocket/, system: 'iq', pitch: 6.35, width: 10.6, thick: 4.4 },
  'iq_228-2500-221': belt(30),
  'iq_228-2500-222': belt(40),
  'iq_228-2500-223': belt(50),
  'iq_228-2500-224': belt(60),
}

/** Longest reach between two wheels (VEX: 20 inches) */
const MAX_REACH = 508
/** Wheels may be this much out of line, mm */
const OUT_OF_LINE = 2.5
/** A belt stretches this much at most */
const STRETCH = 1.7

export interface LoopWheel {
  name: string
  /** middle, world */
  p: Vector3
  /** axis, world */
  n: Vector3
}

/** Teeth of a sprocket or gear, 0 = not one. */
export const teethOf = (name: string) => Number(/(\d+)\s?(?:T\b|Tooth)/.exec(name)?.[1] ?? 0)

/** Radius the loop runs at. */
export function loopRadius(spec: LoopSpec, name: string): number {
  if (spec.kind === 'chain') return spec.pitch / 2 / Math.sin(Math.PI / Math.max(3, teethOf(name)))
  return Number(/^(\d+)mm/.exec(name)?.[1] ?? 0) / 2
}

/** Middle and axis of a wheel from its joints: the hole nearest its centre. */
export function wheelAxis(p: Vector3, joints: Joint[]): { p: Vector3; n: Vector3 } | null {
  const off = (j: Joint) => { const d = j.p.clone().sub(p); return d.addScaledVector(j.n, -d.dot(j.n)).length() }
  const bore = joints.filter((j) => j.k === 0 || j.k === 1 || j.k === 4).sort((a, b) => off(a) - off(b))[0]
  if (!bore || off(bore) > 1.5) return null
  return { p: bore.p.clone().addScaledVector(bore.n, p.clone().sub(bore.p).dot(bore.n)), n: bore.n.clone() }
}

export type LoopFit = { ok: true; id: string; links: number } | { ok: false; why: string }

/** Can a loop run over these two wheels? `id` = try only that one, otherwise the best of the set. */
export function fitLoop(a: LoopWheel, b: LoopWheel, id?: string): LoopFit {
  const found = Object.entries(LOOPS).filter(([key, s]) => (!id || key === id || s.kind === LOOPS[id]?.kind) && s.fits.test(a.name) && s.fits.test(b.name))
  if (!found.length) return { ok: false, why: tr('สองชิ้นนี้ใช้โซ่หรือสายพานเส้นเดียวกันไม่ได้') }
  if (Math.abs(a.n.dot(b.n)) < 0.999) return { ok: false, why: tr('เพลาของสองตัวนี้ไม่ขนานกัน') }
  const d = b.p.clone().sub(a.p)
  const side = d.dot(a.n)
  if (Math.abs(side) > OUT_OF_LINE) return { ok: false, why: tr('สองตัวนี้ไม่อยู่ระนาบเดียวกัน ห่างกัน {0} มม.', Math.round(Math.abs(side))) }
  const reach = d.addScaledVector(a.n, -side).length()
  for (const [key, spec] of found) {
    const [ra, rb] = [loopRadius(spec, a.name), loopRadius(spec, b.name)]
    if (reach < ra + rb + spec.thick / 2) return { ok: false, why: tr('สองตัวนี้ชิดกันเกินไป') }
    if (reach > MAX_REACH) return { ok: false, why: tr('สองตัวนี้ห่างกันเกิน 20 นิ้ว') }
    const { length } = loopPath(a.p, b.p, a.n, ra, rb)
    if (spec.kind === 'chain') return { ok: true, id: key, links: Math.round(length / spec.pitch) }
    if (length >= spec.pitch * 0.98 && length <= spec.pitch * STRETCH) return { ok: true, id: key, links: 1 }
  }
  return { ok: false, why: tr('ไม่มีสายพานที่ยาวพอดีกับระยะนี้') }
}

export interface LoopPath {
  length: number
  /** point `s` mm along the loop, the way it runs and the way out from the wheels */
  at: (s: number, p: Vector3, along: Vector3, out: Vector3) => void
}

/** Closed line around two circles: straight, half around b, straight back, half around a. Runs the way a turn of +n pulls it. */
export function loopPath(a: Vector3, b: Vector3, n: Vector3, ra: number, rb: number): LoopPath {
  const x = b.clone().sub(a)
  x.addScaledVector(n, -x.dot(n))
  const reach = x.length() || 1
  x.divideScalar(reach)
  const y = n.clone().cross(x)
  const lean = Math.asin(Math.max(-1, Math.min(1, (ra - rb) / reach)))
  const straight = Math.sqrt(Math.max(0, reach * reach - (ra - rb) ** 2))
  const roundB = rb * (Math.PI - 2 * lean)
  const roundA = ra * (Math.PI + 2 * lean)
  const length = 2 * straight + roundA + roundB
  // out directions as angles in the (x, y) plane: at -90°+lean the loop leaves a and runs towards b
  const first = -Math.PI / 2 + lean
  const dir = (v: Vector3, angle: number) => v.copy(x).multiplyScalar(Math.cos(angle)).addScaledVector(y, Math.sin(angle))
  return {
    length,
    at: (s, p, along, out) => {
      let t = ((s % length) + length) % length
      const line = (angle: number, from: Vector3, r: number) => {
        dir(out, angle)
        dir(along, angle + Math.PI / 2)
        p.copy(from).addScaledVector(out, r).addScaledVector(along, t)
      }
      const round = (angle: number, centre: Vector3, r: number) => {
        dir(out, angle)
        dir(along, angle + Math.PI / 2)
        p.copy(centre).addScaledVector(out, r)
      }
      if (t < straight) return line(first, a, ra)
      t -= straight
      if (t < roundB) return round(first + t / rb, b, rb)
      t -= roundB
      if (t < straight) return line(-first, b, rb)
      t -= straight
      return round(-first + t / ra, a, ra)
    },
  }
}
