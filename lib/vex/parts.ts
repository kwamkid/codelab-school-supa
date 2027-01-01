// lib/vex/parts.ts — VEX parts catalogue: shared types + search (client and server).

import { tr } from '@/lib/i18n'

export type PartSystem = 'iq' | 'go' | 'v5'
export const PART_SYSTEMS: Record<PartSystem, string> = { iq: 'VEX IQ', go: 'VEX GO', v5: 'VEX V5' }
export const PART_SYSTEM_LOGO: Record<PartSystem, string> = { iq: '/vex/vex-iq-plain.svg', go: '/vex/vex-go.webp', v5: '/vex/vex-v5-plain.svg' }
/** Body colour of models whose CAD file carries no colour. */
export const PART_TINT: Record<PartSystem, string> = { iq: '#7f93b8', go: '#8fb3a5', v5: '#9aa0aa' }

export const partTint = (p: VexPart) => p.hex ?? PART_TINT[p.s]

export interface VexPart {
  id: string
  s: PartSystem
  /** part number */
  pn: string
  name: string
  th: string
  /** category key */
  c: string
  /** outer box in mm, largest first */
  dim: number[]
  /** pieces in one GO kit */
  q: number | null
  /** the CAD file has its own colours */
  col: boolean
  /** real colour in the VEX kits, for models whose CAD carries none */
  hex?: string
  /** hex is the colour of the part's family: no VEX poster or kit list shows this part */
  est?: boolean
  mat?: string[]
  /** lengths it can be cut to / ordered in */
  range?: string[]
  /** what its skin looks like however it lies (lib/vex/shape.ts): finds the part in a CAD file */
  sig?: [number, number, number, number]
  /** version of its model file (start of the sha1): lets the browser keep it (lib/vex/file-cache.ts) */
  v?: string
  /** made by us, not by VEX: imported from a CAD file (vex.own_parts) */
  own?: boolean
  /** taken off the shelf: still there for models that use it */
  hidden?: boolean
}

export interface PartsCatalog {
  cats: [string, string][]
  parts: VexPart[]
  /** one file per set with all its pictures (made by scripts/upload-vex-parts.mjs) */
  packs?: Partial<Record<PartSystem, string>>
}

export interface PlacedPart {
  id: string
  p: [number, number, number]
  q: [number, number, number, number]
  /** chain or belt: the two parts (places in the list) it runs over */
  on?: [number, number]
  /** cable or tube: `on` = the parts at its ends, `at` = the plug on each (lib/vex/lines.ts) */
  at?: [number, number]
  /** points it is led over: [part it lies on, x, y, z in that part's own space] */
  via?: [number, number, number, number][]
}
export interface BuildData {
  v: 1
  /** the set it was started with; missing on models saved before 31 Dec 2026 */
  s?: PartSystem
  parts: PlacedPart[]
}

/** Our own parts: category + id (<set>_own-<10 hex>) */
export const OWN = 'own'
export const OWN_ID_RE = /^(iq|go|v5)_own-[0-9a-f]{10}$/

/** Sets whose parts go into a model of this set: IQ and GO share pins and pitch, V5 stands alone. */
export const USABLE_IN: Record<PartSystem, PartSystem[]> = { iq: ['iq', 'go'], go: ['go', 'iq'], v5: ['v5'] }
/** Part ids start with their set: iq_… go_… v5_… */
export const systemOfPart = (id: string): PartSystem => (id.startsWith('v5_') ? 'v5' : id.startsWith('go_') ? 'go' : 'iq')
/** Set of a model + whether it holds parts that cannot go together. */
export function systemOfBuild(d: BuildData): { system: PartSystem; mixed: boolean } {
  const found = d.parts.map((p) => systemOfPart(p.id))
  const v5 = found.filter((x) => x === 'v5').length
  const mixed = v5 > 0 && v5 < found.length
  const guess: PartSystem = v5 > found.length / 2 ? 'v5' : found.length && found.every((x) => x === 'go') ? 'go' : 'iq'
  const fits = d.s && (!found.length || (d.s === 'v5') === (guess === 'v5'))
  return { system: fits ? d.s! : guess, mixed }
}
export const MIXED_BUILD = tr('ชิ้นส่วน V5 ใช้ร่วมกับ IQ หรือ GO ไม่ได้ ลบออกให้เหลือชุดเดียวก่อน')
export const MAX_BUILD_PARTS = 1500

export interface BuildRow {
  id: string
  name: string
  part_count: number
  created_by_name: string | null
  updated_at: string
  /** small picture, data URL */
  thumb: string | null
  system: PartSystem | null
  /** null = somebody's own model */
  template: TemplateState | null
  /** "name of whom", when it began as a copy */
  copied_from: string | null
  by_student: boolean
  mine: boolean
  canEdit: boolean
  /** own models only: its version in the centre */
  shared?: SharedState | null
}
export type TemplateState = 'pending' | 'live' | 'rejected'
export interface SharedState {
  /** the template everybody sees now */
  live: string | null
  /** the version that waits for a teacher, or was turned down */
  waiting: string | null
  state: TemplateState
  reason: string | null
  /** saved again since it was sent in */
  stale: boolean
}
export interface BuildLists {
  builds: BuildRow[]
  templates: BuildRow[]
  pending: BuildRow[]
  others: BuildRow[]
}

export interface PartFilter {
  system: string
  category: string
  query: string
}
export const ALL = 'all'

export function filterParts(catalog: PartsCatalog, f: PartFilter): VexPart[] {
  const cat = Object.fromEntries(catalog.cats)
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean)
  const systems = Object.keys(PART_SYSTEMS)
  const found = catalog.parts.filter((p) => {
    if (p.hidden) return false
    if (f.system !== ALL && p.s !== f.system) return false
    if (f.category !== ALL && p.c !== f.category) return false
    if (!words.length) return true
    const hay = `${p.name} ${p.th} ${p.pn} ${cat[p.c] ?? ''}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
  return found.sort((a, b) => systems.indexOf(a.s) - systems.indexOf(b.s)) // stable: names stay in order
}
