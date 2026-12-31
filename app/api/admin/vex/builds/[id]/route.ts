// app/api/admin/vex/builds/[id]/route.ts — GET one model · PATCH { name?, data?, thumb?, stats? } · DELETE. Rules: lib/server/vex-builds.ts

import { asBuilder, changeBuild, deleteBuild, openBuild } from '@/lib/server/vex-builds'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export const GET = (request: Request, { params }: Ctx) => asBuilder(request, async (who) => ({ build: await openBuild(who, (await params).id) }))

export const PATCH = (request: Request, { params }: Ctx) => asBuilder(request, async (who) => {
  await changeBuild(who, (await params).id, await request.json())
  return { ok: true }
})

export const DELETE = (request: Request, { params }: Ctx) => asBuilder(request, async (who) => {
  await deleteBuild(who, (await params).id)
  return { ok: true }
})
