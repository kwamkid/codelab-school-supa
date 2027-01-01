// lib/server/vex-parts.ts — VEX parts library (private bucket `vex-parts`), for /vexteam/parts and the example robot of the parent app.
// CAD belongs to VEX Robotics (educational use) → browsers only ever get short-lived signed URLs.

import { createServiceClient } from '@/lib/supabase/server'
import { vexDb } from '@/lib/vex/supabase'
import { OWN, type PartSystem, type PartsCatalog, type VexPart } from '@/lib/vex/parts'

const BUCKET = 'vex-parts'
export const PART_URL_TTL_S = 6 * 3600
/** Signed for longer than promised, so the same URL is handed out again and the browser keeps the file cached. */
const SIGN_FOR_S = 18 * 3600
const signed = new Map<string, { url: string; exp: number }>()
const FILE_RE = /^(glb\/[\w.-]+\.glb|thumbs\/[\w.-]+\.webp|packs\/[\w.-]+\.bin)$/

const storage = () => (createServiceClient() as any).storage.from(BUCKET)

let catalog: { at: number; data: PartsCatalog } | null = null

/** parts.json from the bucket, kept 2 minutes per server instance. */
async function readVexParts(): Promise<PartsCatalog> {
  if (catalog && Date.now() - catalog.at < 120_000) return catalog.data
  const { data, error } = await storage().download('parts.json')
  if (error) throw new Error('อ่านคลังชิ้นส่วนไม่สำเร็จ')
  catalog = { at: Date.now(), data: JSON.parse(await data.text()) }
  return catalog.data
}

/** VEX parts + our own ones. */
export async function readPartsCatalog(): Promise<PartsCatalog> {
  const [vex, own] = await Promise.all([readVexParts(), readOwnParts()])
  return own.length ? { ...vex, cats: [...vex.cats, [OWN, 'ชิ้นของเรา']], parts: [...vex.parts, ...own] } : vex
}

// ── our own parts (vex.own_parts) ──
interface OwnRow {
  id: string
  system: PartSystem
  name: string
  dim: number[]
  sig: VexPart['sig'] | null
  hex: string | null
  hidden: boolean
}
const OWN_COLUMNS = 'id,system,name,dim,sig,hex,hidden'
const ownPart = (r: OwnRow): VexPart => ({
  id: r.id, s: r.system, pn: '', name: r.name, th: 'ชิ้นที่ทำเอง', c: OWN, dim: r.dim, q: null, col: !r.hex, own: true,
  ...(r.sig && { sig: r.sig }), ...(r.hex && { hex: r.hex }), ...(r.hidden && { hidden: true }),
})

async function readOwnParts(): Promise<VexPart[]> {
  const all: OwnRow[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await vexDb().from('own_parts').select(OWN_COLUMNS).order('created_at', { ascending: false }).order('id').range(from, from + 999)
    if (error) throw new Error('อ่านชิ้นส่วนที่ทำเองไม่สำเร็จ')
    all.push(...data)
    if (data.length < 1000) return all.map(ownPart)
  }
}

export async function signPartFiles(files: string[]): Promise<Record<string, string>> {
  const valid = Array.from(new Set(files.filter((f) => FILE_RE.test(f)))).slice(0, 500)
  if (!valid.length) return {}
  const now = Date.now()
  const fresh = (f: string) => (signed.get(f)?.exp ?? 0) - now > PART_URL_TTL_S * 1000
  const missing = valid.filter((f) => !fresh(f))
  if (missing.length) {
    const { data, error } = await storage().createSignedUrls(missing, SIGN_FOR_S)
    if (error) throw new Error(error.message)
    for (const row of data || []) if (row.path && row.signedUrl) signed.set(row.path, { url: row.signedUrl, exp: now + SIGN_FOR_S * 1000 })
  }
  const out: Record<string, string> = {}
  for (const f of valid) if (fresh(f)) out[f] = signed.get(f)!.url
  return out
}
