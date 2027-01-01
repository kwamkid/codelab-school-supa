import { BillingError, assertBranch, billingRoute, billingRpc, getQuotationDetail, getQuotationRow, saveQuotation } from '@/lib/server/billing'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export const GET = billingRoute<Ctx>(async (_req, scope, { params }) => getQuotationDetail(scope, (await params).id))

export const PUT = billingRoute<Ctx>(async (req, scope, { params }) => {
  const { revision, ...body } = await req.json()
  return saveQuotation(scope, body, (await params).id, Number(revision))
})

/** { action: 'bill' } = customer agreed, make the draft bill · { action: 'status', status, reason } */
export const POST = billingRoute<Ctx>(async (req, scope, { params }) => {
  const { id } = await params
  assertBranch(scope, (await getQuotationRow(id)).branch_id)
  const { action, status, reason } = await req.json()
  if (action === 'bill') return billingRpc('billing_quotation_to_bill', { p_id: id, p_admin: scope.adminId })
  if (action === 'status') {
    const why = String(reason || '').trim().slice(0, 300)
    if (status !== 'open' && !why) throw new BillingError('ใส่เหตุผล')
    await billingRpc('billing_quotation_status', { p_id: id, p_status: String(status), p_reason: why, p_admin: scope.adminId })
    return { ok: true }
  }
  throw new BillingError('ไม่รู้จักคำสั่งนี้')
})
