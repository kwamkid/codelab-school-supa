import { billingRoute, billingRpc, readBranches } from '@/lib/server/billing'
import type { BoardRow } from '@/lib/billing/types'

export const dynamic = 'force-dynamic'

/** Everything to collect: bills + courses with a balance. */
export const GET = billingRoute(async (req, scope) => {
  const branches = readBranches(scope, new URL(req.url).searchParams.get('branchId'))
  return { rows: await billingRpc<BoardRow[]>('billing_board', { p_branches: branches }) }
})
