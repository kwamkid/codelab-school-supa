// lib/server/vex-parts.ts — VEX parts library (private bucket `vex-parts`) + saved 3D models (vex.builds).
// CAD belongs to VEX Robotics (educational use) → browsers only ever get short-lived signed URLs.

import { createServiceClient } from '@/lib/supabase/server'
import { vexDb } from '@/lib/vex/supabase'
import { isPartColor, MAX_BUILD_PARTS, type BuildData, type PartsCatalog } from '@/lib/vex/parts'

const BUCKET = 'vex-parts'
export const PART_URL_TTL_S = 6 * 3600
const FILE_RE = /^(glb\/[\w.-]+\.glb|thumbs\/[\w.-]+\.webp)$/

const storage = () => (createServiceClient() as any).storage.from(BUCKET)

let catalog: { at: number; data: PartsCatalog } | null = null

/** parts.json from the bucket, kept 10 minutes per server instance. */
export async function readPartsCatalog(): Promise<PartsCatalog> {
  if (catalog && Date.now() - catalog.at < 600_000) return catalog.data
  const { data, error } = await storage().download('parts.json')
  if (error) throw new Error('อ่านคลังชิ้นส่วนไม่สำเร็จ')
  catalog = { at: Date.now(), data: JSON.parse(await data.text()) }
  return catalog.data
}

export async function signPartFiles(files: string[]): Promise<Record<string, string>> {
  const valid = Array.from(new Set(files.filter((f) => FILE_RE.test(f)))).slice(0, 500)
  if (!valid.length) return {}
  const { data, error } = await storage().createSignedUrls(valid, PART_URL_TTL_S)
  if (error) throw new Error(error.message)
  const out: Record<string, string> = {}
  for (const row of data || []) if (row.path && row.signedUrl) out[row.path] = row.signedUrl
  return out
}

const nums = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'number' && Number.isFinite(x))

/** Client JSON → clean build data (throws a Thai message when it is not one). */
export function parseBuildData(raw: any): BuildData {
  const parts = raw?.parts
  if (!Array.isArray(parts)) throw new Error('ข้อมูลโมเดลไม่ถูกต้อง')
  if (parts.length > MAX_BUILD_PARTS) throw new Error(`โมเดลใหญ่เกินไป (สูงสุด ${MAX_BUILD_PARTS} ชิ้น)`)
  return {
    v: 1,
    parts: parts.map((p: any) => {
      if (typeof p?.id !== 'string' || !/^[\w.-]{1,80}$/.test(p.id) || !nums(p.p, 3) || !nums(p.q, 4)) throw new Error('ข้อมูลโมเดลไม่ถูกต้อง')
      return { id: p.id, p: p.p, q: p.q, ...(isPartColor(p.c) && { c: p.c }) }
    }),
  }
}

export const cleanBuildName = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) : '')

export const buildsTable = () => vexDb().from('builds')
