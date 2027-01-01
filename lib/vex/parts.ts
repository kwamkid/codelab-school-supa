// lib/vex/parts.ts — VEX parts catalogue: shared types + search (client and server).

export type PartSystem = 'iq' | 'go' | 'v5'
export const PART_SYSTEMS: Record<PartSystem, string> = { iq: 'VEX IQ', go: 'VEX GO', v5: 'VEX V5' }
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

/** Our own parts: category + id (<set>_own-<10 hex>) */
export const OWN = 'own'

/** Part ids start with their set: iq_… go_… v5_… */
export const systemOfPart = (id: string): PartSystem => (id.startsWith('v5_') ? 'v5' : id.startsWith('go_') ? 'go' : 'iq')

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
