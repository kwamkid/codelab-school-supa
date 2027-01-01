// lib/vex/race/racer.ts — what a robot can do on the race track, taken from its real stats (lib/vex/stats.ts).
// Nothing is typed in: change the gears, the wheels or the weight and the race changes.

import { tr } from '@/lib/i18n'
import type { RobotStats, StatsSet, WheelKind } from '../stats'
import type { Ground } from './maps'

/** Real robots crawl (IQ about 0.4 m/s): speeds are shown this many times faster, the same for every robot of a set. */
export const PACE: Record<StatsSet, number> = { iq: 6, v5: 2.5 }
/** the track has bends: faster than this nobody can steer, game m/s */
const TOP = 6.5

export interface Racer {
  kg: number
  /** wheels turning free, game m/s */
  top: number
  /** all drive motors after the gears, N at the floor standing still */
  push: number
  /** V5 motors keep their force up to here (share of full speed), see stats.ts */
  hold?: number
  /** grip ahead and sideways on tiles */
  grip: number
  side: number
  /** degrees per second */
  turn: number
  /** how hard it is to knock over, forwards-backwards and sideways: wheels' reach ÷ height of the centre of gravity */
  steady: { long: number; side: number }
  /** share of the weight lost to rolling, per ground */
  loss: Record<Ground, number>
  /** game m/s ÷ this = real m/s */
  pace: number
}
/** Grip left on each ground. */
export const HOLDS: Record<Ground, number> = { tile: 1, rough: 0.85, sand: 0.75 }
/** Rolling loss per wheel kind for a 64 mm wheel; bigger wheels roll over it more easily. Guesses, like the grip in stats.ts. */
const LOSS: Record<WheelKind, Record<Ground, number>> = {
  tyre: { tile: 0.03, rough: 0.22, sand: 0.27 },
  smooth: { tile: 0.02, rough: 0.3, sand: 0.34 },
  omni: { tile: 0.035, rough: 0.34, sand: 0.38 },
  mecanum: { tile: 0.05, rough: 0.38, sand: 0.42 },
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** null = it cannot drive. */
export function racerOf({ facts, drive, scores }: RobotStats): Racer | null {
  if (!drive || !(drive.free > 0) || !(facts.mass > 0) || !facts.wheels.length) return null
  const kg = facts.mass / 1000
  const wheels = facts.wheels.reduce((s, w) => s + w.count, 0)
  const loss = (on: Ground) => facts.wheels.reduce((s, w) => s + w.count * LOSS[w.kind][on] * (on === 'tile' ? 1 : clamp((64 / w.mm) ** 0.6, 0.5, 1.6)), 0) / wheels + ((100 - scores.quality) / 100) * 0.04
  const pace = PACE[facts.set]
  const steady = (deg: number) => clamp(Math.tan((deg * Math.PI) / 180), 0.15, 4)
  return {
    kg, pace, steady: { long: steady(facts.tipLong), side: steady(facts.tipSide) }, push: drive.force, hold: drive.hold, top: Math.min(TOP, drive.free * pace),
    grip: clamp(drive.grip / (kg * 9.81), 0.1, 1.2), side: clamp(facts.side / (kg * 9.81), 0.1, 0.9), turn: clamp(facts.turn, 60, 160),
    loss: { tile: loss('tile'), rough: loss('rough'), sand: loss('sand') },
  }
}

/** Robots driven by the computer: one fast and weak, one even, one strong. They weigh what the player's set weighs. */
export type RivalLook = 'low' | 'plain' | 'big'
export const rivals = (set: StatsSet): { name: string; look: RivalLook; racer: Racer }[] => {
  const k = set === 'v5' ? 5 : 1
  const pace = PACE[set]
  return [
    { name: tr('สายเร็ว'), look: 'low', racer: { kg: k, top: 3.78, push: 4.6 * k, grip: 0.8, side: 0.42, steady: { long: 2.6, side: 2.2 }, turn: 150, loss: { tile: 0.03, rough: 0.3, sand: 0.34 }, pace } },
    { name: tr('สายลุย'), look: 'big', racer: { kg: 1.5 * k, top: 3, push: 26 * k, grip: 0.9, side: 0.7, steady: { long: 1.9, side: 1.7 }, turn: 135, loss: { tile: 0.04, rough: 0.1, sand: 0.14 }, pace } },
    { name: tr('สายสมดุล'), look: 'plain', racer: { kg: 1.1 * k, top: 3, push: 12 * k, grip: 0.9, side: 0.6, steady: { long: 2.1, side: 1.8 }, turn: 150, loss: { tile: 0.03, rough: 0.24, sand: 0.3 }, pace } },
  ]
}
