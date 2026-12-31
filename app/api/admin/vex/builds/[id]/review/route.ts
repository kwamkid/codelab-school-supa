// POST { ok, reason? } → approve or turn down what a student sent in (teachers and admins)

import { asBuilder, reviewBuild } from '@/lib/server/vex-builds'

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) => asBuilder(request, async (who) => {
  const { ok, reason } = await request.json()
  await reviewBuild(who, (await params).id, ok === true, reason)
  return { ok: true }
})
