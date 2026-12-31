// lib/server/vex-parts.ts — VEX parts library (private bucket `vex-parts`) + saved 3D models (vex.builds).
// CAD belongs to VEX Robotics (educational use) → browsers only ever get short-lived signed URLs.

import { createServiceClient } from '@/lib/supabase/server'
import { vexDb } from '@/lib/vex/supabase'
import { MAX_VIA } from '@/lib/vex/lines'
import { MAX_BUILD_PARTS, MIXED_BUILD, PART_SYSTEMS, systemOfBuild, type BuildData, type PartsCatalog } from '@/lib/vex/parts'

const BUCKET = 'vex-parts'
export const PART_URL_TTL_S = 6 * 3600
/** Signed for longer than promised, so the same URL is handed out again and the browser keeps the file cached. */
const SIGN_FOR_S = 18 * 3600
const signed = new Map<string, { url: string; exp: number }>()
const FILE_RE = /^(glb\/[\w.-]+\.glb|thumbs\/[\w.-]+\.webp|packs\/[\w.-]+\.bin)$/

const storage = () => (createServiceClient() as any).storage.from(BUCKET)

let catalog: { at: number; data: PartsCatalog } | null = null

/** parts.json from the bucket, kept 2 minutes per server instance. */
export async function readPartsCatalog(): Promise<PartsCatalog> {
  if (catalog && Date.now() - catalog.at < 120_000) return catalog.data
  const { data, error } = await storage().download('parts.json')
  if (error) throw new Error('อ่านคลังชิ้นส่วนไม่สำเร็จ')
  catalog = { at: Date.now(), data: JSON.parse(await data.text()) }
  return catalog.data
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
      if (typeof p?.id !== 'string' || !/^[\w.-]{1,80}$/.test(p.id) || !nums(p.p, 3) || !nums(p.q, 4)) throw new Error('ข้อมูลโมเดลไม่ถูกต้อง')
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
