import { billingRoute, billingRpc, createPaid, saveBill } from '@/lib/server/billing'

export const dynamic = 'force-dynamic'

/** Create a bill; `issue: true` gives it a number at once · `payment` also takes the money and issues the paper. */
export const POST = billingRoute(async (req, scope) => {
  const { issue, payment, ...body } = await req.json()
  if (payment) return createPaid(scope, body, payment)
  const saved = await saveBill(scope, body, null, null)
  if (issue) await billingRpc('billing_issue_bill', { p_id: saved.id, p_admin: scope.adminId })
  return saved
})
