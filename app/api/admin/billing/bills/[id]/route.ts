import { BillingError, assertBranch, billingRoute, billingRpc, getBillDetail, getBillRow, saveBill } from '@/lib/server/billing'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export const GET = billingRoute<Ctx>(async (_req, scope, { params }) => getBillDetail(scope, (await params).id))

/** Edit. `revision` = the one the form was opened with, so two people never overwrite each other. */
export const PUT = billingRoute<Ctx>(async (req, scope, { params }) => {
  const { id } = await params
  const { issue, revision, ...body } = await req.json()
  const saved = await saveBill(scope, body, id, Number(revision))
  if (issue) await billingRpc('billing_issue_bill', { p_id: id, p_admin: scope.adminId })
  return saved
})

/** { action: 'issue' } | { action: 'void', reason } */
export const POST = billingRoute<Ctx>(async (req, scope, { params }) => {
  const { id } = await params
  assertBranch(scope, (await getBillRow(id)).branch_id)
  const { action, reason } = await req.json()
  if (action === 'issue') return { number: await billingRpc('billing_issue_bill', { p_id: id, p_admin: scope.adminId }) }
  if (action === 'void') {
    const why = String(reason || '').trim().slice(0, 300)
    if (!why) throw new BillingError('ใส่เหตุผลที่ยกเลิก')
    await billingRpc('billing_void_bill', { p_id: id, p_reason: why, p_admin: scope.adminId })
    return { ok: true }
  }
  throw new BillingError('ไม่รู้จักคำสั่งนี้')
})
