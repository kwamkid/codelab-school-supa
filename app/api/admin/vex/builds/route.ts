// app/api/admin/vex/builds/route.ts
// GET → { builds (mine), templates, pending, others (admins) }, no part data · ?count=pending → { pending: n } · POST { name, data, thumb, stats } → { id }

import { asBuilder, countPending, createBuild, listBuilds } from '@/lib/server/vex-builds'

export const dynamic = 'force-dynamic'

export const GET = (request: Request) => asBuilder(request, async (who) =>
  (new URL(request.url).searchParams.get('count') === 'pending' ? { pending: await countPending() } : listBuilds(who)))

export const POST = (request: Request) => asBuilder(request, async (who) => ({ id: await createBuild(who, await request.json()) }))
