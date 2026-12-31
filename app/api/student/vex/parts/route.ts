// app/api/student/vex/parts/route.ts — same answers as /api/admin/vex/parts, for a signed-in student (read only)

import { NextResponse } from 'next/server'
import { asStudent } from '@/lib/server/student-session'
import { PART_URL_TTL_S, readPartsCatalog, signPartFiles } from '@/lib/server/vex-parts'

export const dynamic = 'force-dynamic'

export const GET = (request: Request) => asStudent(request, async () => NextResponse.json(await readPartsCatalog()))

export const POST = (request: Request) => asStudent(request, async () => {
  const body = await request.json().catch(() => ({}))
  const files: string[] = Array.isArray(body?.files) ? body.files.filter((f: unknown) => typeof f === 'string') : []
  return NextResponse.json({ urls: await signPartFiles(files), ttl: PART_URL_TTL_S })
})
