// POST → publish my model (or its new version) as a template, { state: 'live' }

import { asBuilder, shareBuild } from '@/lib/server/vex-builds'

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) => asBuilder(request, async (who) => ({ state: await shareBuild(who, (await params).id) }))
