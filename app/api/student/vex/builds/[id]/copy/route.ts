// POST → my own copy of a template, { id }

import { asStudentBuilder } from '@/lib/server/student-session'
import { copyBuild } from '@/lib/server/vex-builds'

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) => asStudentBuilder(request, async (who) => ({ id: await copyBuild(who, (await params).id) }))
