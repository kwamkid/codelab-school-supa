import { billingRoute, billingRpc, saveBill } from '@/lib/server/billing'

export const dynamic = 'force-dynamic'

/** Create a bill; `issue: true` gives it a number at once. */
export const POST = billingRoute(async (req, scope) => {
  const { issue, ...body } = await req.json()
  const saved = await saveBill(scope, body, null, null)
  if (issue) await billingRpc('billing_issue_bill', { p_id: saved.id, p_admin: scope.adminId })
  return saved
})
