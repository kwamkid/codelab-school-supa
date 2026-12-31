// lib/vex/parts.ts — VEX parts catalogue: shared types + search (client and server).

export type PartSystem = 'iq' | 'go' | 'v5'
export const PART_SYSTEMS: Record<PartSystem, string> = { iq: 'VEX IQ', go: 'VEX GO', v5: 'VEX V5' }
/** Body colour of models whose CAD file carries no colour. */
export const PART_TINT: Record<PartSystem, string> = { iq: '#7f93b8', go: '#8fb3a5', v5: '#9aa0aa' }

/** Joining pieces a shade darker, so they stand out between beams of the same colour. */
export const JOINER_TINT = '#46536f'
const JOINERS = ['pin', 'standoff', 'connector', 'shaft']
export const partTint = (p: VexPart) => (p.s !== 'v5' && JOINERS.includes(p.c) ? JOINER_TINT : PART_TINT[p.s])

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
  mat?: string[]
  /** lengths it can be cut to / ordered in */
  range?: string[]
}

export interface PartsCatalog {
  cats: [string, string][]
  parts: VexPart[]
}

export interface PlacedPart {
  id: string
  p: [number, number, number]
  q: [number, number, number, number]
}
export interface BuildData {
  v: 1
  parts: PlacedPart[]
}
export const MAX_BUILD_PARTS = 1500

export interface BuildRow {
  id: string
  name: string
  part_count: number
  created_by_name: string | null
  updated_at: string
  canEdit: boolean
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
    if (f.system !== ALL && p.s !== f.system) return false
    if (f.category !== ALL && p.c !== f.category) return false
    if (!words.length) return true
    const hay = `${p.name} ${p.th} ${p.pn} ${cat[p.c] ?? ''}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
  return found.sort((a, b) => systems.indexOf(a.s) - systems.indexOf(b.s)) // stable: names stay in order
}
