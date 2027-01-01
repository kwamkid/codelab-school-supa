// lib/vex/lines.ts — cables and air tubes: which plugs a part has, what may be joined, where the line runs, how long it is. Pure maths.
// A line is a placed part with `on` = the two parts, `at` = the plug on each, `via` = points it is led over.
// New cable = one row in LINES · new device = one row in PLUGS (measured in the GLB, part space, mm).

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

const plug = (kind: PlugKind, p: V3, n: V3, label: string, hub = false): Plug => ({ kind, p, n, label, ...(hub && { hub }) })
const smart = (p: V3, n: V3) => [plug('smart', p, n, tr('พอร์ต'))]
const air = (p: V3, n: V3, label = tr('ช่องเสียบสายลม')) => plug('air', p, n, label)

