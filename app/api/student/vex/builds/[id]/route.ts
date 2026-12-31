// app/api/student/vex/builds/[id]/route.ts — GET (own or template) · PATCH · DELETE one of the student's own. Rules: lib/server/vex-builds.ts

import { asStudentBuilder } from '@/lib/server/student-session'
import { changeBuild, deleteBuild, openBuild } from '@/lib/server/vex-builds'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export const GET = (request: Request, { params }: Ctx) => asStudentBuilder(request, async (who) => ({ build: await openBuild(who, (await params).id) }))

export const PATCH = (request: Request, { params }: Ctx) => asStudentBuilder(request, async (who) => {
  await changeBuild(who, (await params).id, await request.json())
  return { ok: true }
})

export const DELETE = (request: Request, { params }: Ctx) => asStudentBuilder(request, async (who) => {
  await deleteBuild(who, (await params).id)
  return { ok: true }
})
