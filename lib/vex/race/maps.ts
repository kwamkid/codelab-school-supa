// lib/vex/race/maps.ts — the race maps. A map is only data: one more map = one more object in MAPS, nothing else knows a
// map by name. `node scripts/check-race.mjs` drives every map by itself after a change.
// `at` / `from` / `to` = place along the road counted in points (2.5 = half-way from point 2 to point 3).

import { tr } from '@/lib/i18n'

export type Ground = 'tile' | 'rough' | 'sand'
export type ItemKind = 'turbo' | 'magnet' | 'grip'
export type SignTone = 'hill' | 'bend' | 'rough' | 'sand' | 'fast'
export interface RaceMap {
  id: string
  name: string
  text: string
  laps: number
  /** seconds for the time star */
  par: number
  /** middle of the road [x, z, height, width], metres, closed loop; the start is point 0 */
  points: [number, number, number, number][]
  grounds: { from: number; to: number; kind: Ground }[]
  /** road leaning sideways: m up per m, + = left side higher (good on the outside of a bend) */
  banks: { from: number; to: number; lean: number }[]
  /** rounded hump across the road */
  humps: { at: number; long: number; high: number }[]
  /** stands on pillars, so the road can pass under */
  bridges: { from: number; to: number }[]
  /** rows of coins; lane -1 (right edge) … 1 (left edge) */
  coins: { at: number; n: number; lane: number; to?: number }[]
  /** never just before a hill, stones or sand: the item would hide what the robot lacks there */
  items: { at: number; lane: number; kind: ItemKind }[]
  signs: { at: number; text: string; tone: SignTone }[]
}

export const MAPS: RaceMap[] = [
  {
    id: 'hill-loop', name: tr('เนินวนสะพาน'), text: tr('ทางตรงยาว เนินชัน สะพาน โค้งลาดเอียง ทางขรุขระ และทราย'), laps: 2, par: 85,
    points: [
      [-4, 11, 0, 3.4], [4, 11, 0, 3.2], [11, 10.5, 0, 2.8], [15, 6.5, 0.1, 2.8], [14.8, 1, 1.75, 2.7],
      [11.5, -4, 3.4, 2.8], [5.5, -5, 3.45, 2.6], [0.5, -2.2, 3.1, 2.3], [-5, 1.6, 2.4, 2.3], [-11, 2.6, 1, 2.6],
      [-15.8, 0, 0.05, 2.8], [-15.5, -5.5, 0, 2.8], [-10.5, -8.5, 0, 2.8], [-4.5, -7.6, 0, 2.6], [-1.4, -3.2, 0, 2.5],
      [-0.4, 2, 0, 2.6], [-3.8, 5.9, 0, 2.8], [-9.5, 5.9, 0, 2.7], [-13.4, 8.5, 0, 2.6], [-9.8, 11.2, 0, 3],
    ],
    grounds: [{ from: 11.2, to: 13.3, kind: 'rough' }, { from: 15.8, to: 17.6, kind: 'sand' }],
    banks: [{ from: 9.7, to: 11.3, lean: 0.3 }],
    humps: [{ at: 1.25, long: 1.8, high: 0.22 }, { at: 1.6, long: 1.8, high: 0.28 }, { at: 9.1, long: 2, high: 0.3 }],
    bridges: [{ from: 6.2, to: 8.6 }],
    coins: [
      { at: 0.35, n: 5, lane: 0 }, { at: 2.2, n: 6, lane: 0.5, to: -0.5 }, { at: 4, n: 5, lane: -0.45 }, { at: 5.5, n: 4, lane: 0.5 },
      { at: 7.1, n: 6, lane: -0.4, to: 0.4 }, { at: 10.1, n: 5, lane: 0.55 }, { at: 12, n: 6, lane: -0.5, to: 0.5 }, { at: 14.2, n: 5, lane: 0 },
      { at: 16.4, n: 5, lane: 0.6 }, { at: 18.2, n: 3, lane: 0.5 },
    ],
    items: [{ at: 5.6, lane: 0.3, kind: 'turbo' }, { at: 6.9, lane: -0.3, kind: 'magnet' }, { at: 12.4, lane: -0.4, kind: 'grip' }, { at: 18.6, lane: 0.3, kind: 'turbo' }],
    signs: [
      { at: 2.9, text: tr('เนินชัน'), tone: 'hill' }, { at: 9.4, text: tr('โค้งลาดเอียง'), tone: 'bend' }, { at: 11.05, text: tr('ทางขรุขระ'), tone: 'rough' },
      { at: 15.6, text: tr('ทราย'), tone: 'sand' }, { at: 19.6, text: tr('ทางตรงยาว'), tone: 'fast' },
    ],
  },
]
