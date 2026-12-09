// app/api/admin/students/photo-urls/route.ts
// POST { paths: string[] } → { urls: { [path]: signedUrl } } (1 h) — ONE storage call.
// Fed by lib/student-photos.ts, which batches every avatar on the page.

import { NextResponse } from 'next/server'
import { requireStaff, bearer } from '@/lib/server/admin-auth'
import { SIGNED_URL_TTL_S, signStudentPhotos } from '@/lib/server/student-photos'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const staff = await requireStaff(bearer(request.headers.get('authorization')))
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status })
  try {
    const body = await request.json().catch(() => ({}))
    const paths: string[] = Array.isArray(body?.paths) ? body.paths.filter((p: unknown) => typeof p === 'string') : []
    const urls = await signStudentPhotos(paths)
    return NextResponse.json({ urls, ttl: SIGNED_URL_TTL_S })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
