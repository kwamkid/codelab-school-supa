// POST → send my model in; it is a template once a teacher has approved it, { state: 'pending' }

import { asStudentBuilder } from '@/lib/server/student-session'
import { shareBuild } from '@/lib/server/vex-builds'

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) => asStudentBuilder(request, async (who) => ({ state: await shareBuild(who, (await params).id) }))
