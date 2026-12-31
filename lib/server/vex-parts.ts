// lib/server/vex-parts.ts — VEX parts library (private bucket `vex-parts`) + saved 3D models (vex.builds).
// CAD belongs to VEX Robotics (educational use) → browsers only ever get short-lived signed URLs.

import { createServiceClient } from '@/lib/supabase/server'
import { vexDb } from '@/lib/vex/supabase'
import { MAX_VIA } from '@/lib/vex/lines'
import { MAX_BUILD_PARTS, MIXED_BUILD, OWN, OWN_ID_RE, PART_SYSTEMS, systemOfBuild, systemOfPart, type BuildData, type PartSystem, type PartsCatalog, type VexPart } from '@/lib/vex/parts'
import { cleanStats } from '@/lib/vex/stats'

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
export const ownPartsTable = () => vexDb().from('own_parts')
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
    const { data, error } = await ownPartsTable().select(OWN_COLUMNS).order('created_at', { ascending: false }).order('id').range(from, from + 999)
    if (error) throw new Error('อ่านชิ้นส่วนที่ทำเองไม่สำเร็จ')
    all.push(...data)
    if (data.length < 1000) return all.map(ownPart)
  }
}

export const MAX_OWN_AT_ONCE = 60
export const ownFiles = (id: string) => ({ glb: `glb/${id}.glb`, thumb: `thumbs/${id}.webp` })

/** Ids for new parts with an address to send each file to (valid 2 h). Nothing is saved yet. */
export async function reserveOwnParts(system: PartSystem, count: number) {
  return Promise.all(Array.from({ length: count }, async () => {
    const id = `${system}_own-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`
    const [glb, thumb] = await Promise.all(Object.values(ownFiles(id)).map(async (file) => {
      const { data, error } = await storage().createSignedUploadUrl(file)
      if (error) throw new Error(error.message)
      return data.signedUrl as string
    }))
    return { id, glb, thumb }
  }))
}

/** Client JSON → rows, only for parts whose model has arrived. */
export async function saveOwnParts(raw: any, by: { id: string; name: string | null }): Promise<VexPart[]> {
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_OWN_AT_ONCE) throw new Error('ข้อมูลชิ้นส่วนไม่ถูกต้อง')
  const rows = raw.map((p: any) => {
    const name = cleanBuildName(p?.name)
    if (typeof p?.id !== 'string' || !OWN_ID_RE.test(p.id) || !name || !nums(p.dim, 3) || (p.sig != null && !nums(p.sig, 4))) throw new Error('ข้อมูลชิ้นส่วนไม่ถูกต้อง')
    return {
      id: p.id, system: systemOfPart(p.id), name, dim: p.dim, sig: p.sig ?? null,
      hex: typeof p.hex === 'string' && /^#[0-9a-f]{6}$/i.test(p.hex) ? p.hex : null,
      source: cleanBuildName(p.source) || null, created_by: by.id, created_by_name: by.name,
    }
  })
  const there = await Promise.all(rows.map(async (r) => !(await storage().info(ownFiles(r.id).glb)).error))
  if (there.includes(false)) throw new Error('ไฟล์ของชิ้นส่วนยังขึ้นไม่ครบ ลองนำเข้าอีกครั้ง')
  const { data, error } = await ownPartsTable().insert(rows).select(OWN_COLUMNS)
  if (error) throw new Error(error.message)
  return data.map(ownPart)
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

const nums = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'number' && Number.isFinite(x))

/** Client JSON → clean build data (throws a Thai message when it is not one). */
export function parseBuildData(raw: any): BuildData {
  const parts = raw?.parts
  if (!Array.isArray(parts)) throw new Error('ข้อมูลโมเดลไม่ถูกต้อง')
  if (parts.length > MAX_BUILD_PARTS) throw new Error(`โมเดลใหญ่เกินไป (สูงสุด ${MAX_BUILD_PARTS} ชิ้น)`)
  const data: BuildData = {
    v: 1,
    s: Object.keys(PART_SYSTEMS).includes(raw.s) ? raw.s : undefined,
    parts: parts.map((p: any) => {
      if (typeof p?.id !== 'string' || !/^[\w.-]{1,160}$/.test(p.id) || !nums(p.p, 3) || !nums(p.q, 4)) throw new Error('ข้อมูลโมเดลไม่ถูกต้อง')
      if (p.on === undefined) return { id: p.id, p: p.p, q: p.q }
      if (!nums(p.on, 2) || p.on[0] === p.on[1] || !p.on.every((i: number) => Number.isInteger(i) && i >= 0 && i < parts.length)) throw new Error('ข้อมูลโมเดลไม่ถูกต้อง')
      const whole = (i: unknown, below: number) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < below
      const on = [p.on[0], p.on[1]] as [number, number]
      if (p.at === undefined && p.via === undefined) return { id: p.id, p: p.p, q: p.q, on }
      if (!nums(p.at, 2) || !p.at.every((i: number) => whole(i, 100))) throw new Error('ข้อมูลโมเดลไม่ถูกต้อง')
      if (p.via !== undefined && (!Array.isArray(p.via) || p.via.length > MAX_VIA || !p.via.every((v: any) => nums(v, 4) && whole(v[0], parts.length)))) throw new Error('ข้อมูลโมเดลไม่ถูกต้อง')
      return { id: p.id, p: p.p, q: p.q, on, at: [p.at[0], p.at[1]] as [number, number], ...(p.via?.length && { via: p.via }) }
    }),
  }
  const { system, mixed } = systemOfBuild(data)
  if (mixed) throw new Error(MIXED_BUILD)
  return { ...data, s: system }
}

/** Small picture of the model made by the builder, or null. */
export const cleanThumb = (v: unknown) => (typeof v === 'string' && v.length < 80_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null)

export const cleanBuildName = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) : '')

export const buildsTable = () => vexDb().from('builds')
export const BUILD_LIST_COLUMNS = 'id,name,part_count,created_by,created_by_name,updated_at,thumb,system:data->>s'

/** Client JSON → a new row, the owner still to be added (staff and student routes). */
export function newBuild(body: any) {
  const name = cleanBuildName(body?.name)
  if (!name) throw new Error('กรุณาตั้งชื่อโมเดล')
  const data = parseBuildData(body?.data)
  return { name, data, thumb: cleanThumb(body?.thumb), stats: cleanStats(body?.stats), part_count: data.parts.length }
}

/** Client JSON { name?, data?, thumb?, stats? } → columns to change. */
export function buildPatch(body: any) {
  const patch: Record<string, unknown> = {}
  if (body?.name !== undefined) {
    patch.name = cleanBuildName(body.name)
    if (!patch.name) throw new Error('กรุณาตั้งชื่อโมเดล')
  }
  if (body?.data !== undefined) {
    const data = parseBuildData(body.data)
    patch.data = data
    patch.updated_at = new Date().toISOString() // "last saved" on the card: a new name alone does not count
    patch.part_count = data.parts.length
    patch.thumb = cleanThumb(body.thumb)
    patch.stats = cleanStats(body.stats)
  }
  if (!Object.keys(patch).length) throw new Error('ไม่มีข้อมูลให้แก้')
  return patch
}
