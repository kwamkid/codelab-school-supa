// lib/vex/game/picks.ts — what lies on the road and what it does. A new item = one row here + its name in
// components/vex/game/words.ts.

import { NO_BOOST, type Body, type Boost } from './body'
import type { Track } from './track'

interface ItemKindRow {
  /** seconds */
  lasts: number
  boost?: Partial<Boost>
  /** coins come from this far, m */
  pull?: number
  tone: string
  /** colour in the 3D world */
  color: string
}
export const ITEMS = {
  turbo: { lasts: 2.5, boost: { speed: 1.5, force: 1.7 }, tone: 'orange', color: '#ff7a1a' },
  magnet: { lasts: 7, pull: 1.7, tone: 'magenta', color: '#c026d3' },
  grip: { lasts: 7, boost: { side: 1.5, sure: true }, tone: 'aqua', color: '#0ea5a0' },
} as const satisfies Record<string, ItemKindRow>
export type ItemKind = keyof typeof ITEMS
export const ITEM_KINDS = Object.keys(ITEMS) as ItemKind[]
const row = (k: ItemKind): ItemKindRow => ITEMS[k]
const REACH = 0.42

/** Items that are working right now. */
export class Powers {
  left = Object.fromEntries(ITEM_KINDS.map((k) => [k, 0])) as Record<ItemKind, number>
  tick(dt: number) { for (const k of ITEM_KINDS) this.left[k] = Math.max(0, this.left[k] - dt) }
  take(k: ItemKind) { this.left[k] = row(k).lasts }
  get on() { return ITEM_KINDS.filter((k) => this.left[k] > 0) }
  get boost(): Boost { return this.on.reduce((b, k) => ({ ...b, ...row(k).boost }), NO_BOOST) }
  get pull() { return Math.max(REACH, ...this.on.map((k) => row(k).pull ?? 0)) }
}

export interface Pick { x: number; y: number; z: number; kind: 'coin' | ItemKind; gone: boolean; i: number }
/** Everything on the road at the start of a lap. */
export function layOut(track: Track): Pick[] {
  const picks: Pick[] = [], { map } = track
  for (const c of map.coins) for (let k = 0; k < c.n; k++) {
    let i = track.index(c.at)
    const goal = track.spot(i).s + k * 0.75
    while (track.spot(i).s < goal && i < track.n - 1) i++
    picks.push({ ...track.place(i, c.lane + ((c.to ?? c.lane) - c.lane) * (k / Math.max(1, c.n - 1)), 0.28), kind: 'coin', gone: false, i })
  }
  for (const t of map.items) picks.push({ ...track.place(track.index(t.at), t.lane, 0.38), kind: t.kind, gone: false, i: track.index(t.at) })
  return picks
}
/** What the robot touches now; it is gone from the road then. */
export function pickUp(picks: Pick[], body: Body, pull: number): Pick[] {
  return picks.filter((p) => {
    if (p.gone) return false
    const near = Math.abs(p.i - body.i)
    if (Math.min(near, body.track.n - near) > 90) return false
    const far = Math.hypot(p.x - body.x, p.z - body.z)
    if (far > (p.kind === 'coin' ? pull : REACH) || p.y - body.y > 1) return false
    return (p.gone = true)
  })
}
