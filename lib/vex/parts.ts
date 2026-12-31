// lib/vex/parts.ts — VEX parts catalogue: shared types + search (client and server).

export type PartSystem = 'iq' | 'go' | 'v5'
export const PART_SYSTEMS: Record<PartSystem, string> = { iq: 'VEX IQ', go: 'VEX GO', v5: 'VEX V5' }
/** Body colour of models whose CAD file carries no colour. */
export const PART_TINT: Record<PartSystem, string> = { iq: '#7f93b8', go: '#8fb3a5', v5: '#9aa0aa' }

/** Joining pieces a shade darker, so they stand out between beams of the same colour. */
export const JOINER_TINT = '#46536f'
const JOINERS = ['pin', 'standoff', 'connector', 'shaft']
const RUBBER_TINT = '#2b2d31'
const RUBBER = /\b(tire|belt|rubber|silicone|tread)\b(?!.*\banchor\b)/i
export const partTint = (p: VexPart) =>
  RUBBER.test(p.name) ? RUBBER_TINT : p.s !== 'v5' && JOINERS.includes(p.c) ? JOINER_TINT : PART_TINT[p.s]

/** Colours a part can be painted with in the builder. Saved by key: never rename one. */
export const PART_COLORS = {
  red: { th: 'แดง', hex: '#d3232e' },
  orange: { th: 'ส้ม', hex: '#f26a21' },
  yellow: { th: 'เหลือง', hex: '#f7c600' },
  lime: { th: 'เขียวอ่อน', hex: '#8cc63f' },
  green: { th: 'เขียว', hex: '#00843d' },
  teal: { th: 'เขียวน้ำทะเล', hex: '#00a3ad' },
  sky: { th: 'ฟ้า', hex: '#3fa9e5' },
  blue: { th: 'น้ำเงิน', hex: '#0057b8' },
  purple: { th: 'ม่วง', hex: '#6f3fa0' },
  pink: { th: 'ชมพู', hex: '#e8308a' },
  white: { th: 'ขาว', hex: '#f2f3f5' },
  silver: { th: 'เทาอ่อน', hex: '#b1b5bb' },
  gray: { th: 'เทาเข้ม', hex: '#565b63' },
  black: { th: 'ดำ', hex: '#1f2126' },
} as const
export type PartColor = keyof typeof PART_COLORS
export const isPartColor = (v: unknown): v is PartColor => typeof v === 'string' && Object.prototype.hasOwnProperty.call(PART_COLORS, v)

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
  /** painted colour; none = the part's own */
  c?: PartColor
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
