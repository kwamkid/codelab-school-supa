// app/api/admin/vex/parts/route.ts
// GET                       → parts catalogue (names, sizes, kit counts)
// POST { files: string[] }  → { urls: { [file]: signedUrl }, ttl } — ONE storage call, batched by lib/vex/part-files.ts

import { NextResponse } from 'next/server'
import { requireViewer } from '@/lib/vex/api'
import { PART_URL_TTL_S, readPartsCatalog, signPartFiles } from '@/lib/server/vex-parts'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const staff = await requireViewer(request)
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status })
  try {
    return NextResponse.json(await readPartsCatalog())
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const staff = await requireViewer(request)
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status })
  try {
    const body = await request.json().catch(() => ({}))
    const files: string[] = Array.isArray(body?.files) ? body.files.filter((f: unknown) => typeof f === 'string') : []
    return NextResponse.json({ urls: await signPartFiles(files), ttl: PART_URL_TTL_S })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
