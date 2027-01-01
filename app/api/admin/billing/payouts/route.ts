import { billingRoute, readBranches } from '@/lib/server/billing'
import { cancelPayout, listPayouts, savePayout } from '@/lib/server/payouts'

export const dynamic = 'force-dynamic'

/** ?tripId= one trip · ?branchId= one branch */
export const GET = billingRoute(async (req, scope) => {
  const q = new URL(req.url).searchParams
  return listPayouts(readBranches(scope, q.get('branchId')), q.get('tripId'))
})
export const POST = billingRoute(async (req, scope) => savePayout(scope, await req.json()))
export const DELETE = billingRoute(async (req, scope) => cancelPayout(scope, await req.json()))
