// POST → my own copy of a template, { id }

import { asBuilder, copyBuild } from '@/lib/server/vex-builds'

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) => asBuilder(request, async (who) => ({ id: await copyBuild(who, (await params).id) }))
