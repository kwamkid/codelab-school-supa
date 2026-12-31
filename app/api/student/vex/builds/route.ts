// app/api/student/vex/builds/route.ts — GET my models + templates · POST { name, data, thumb, stats } → { id }

import { asStudentBuilder } from '@/lib/server/student-session'
import { createBuild, listBuilds } from '@/lib/server/vex-builds'

export const dynamic = 'force-dynamic'

export const GET = (request: Request) => asStudentBuilder(request, listBuilds)
export const POST = (request: Request) => asStudentBuilder(request, async (who) => ({ id: await createBuild(who, await request.json()) }))
