import { BillingError, billingRoute, billingRpc, readBranches } from '@/lib/server/billing'
import { DOCUMENT_KINDS } from '@/lib/billing/labels'
import type { DocumentRow } from '@/lib/billing/types'

export const dynamic = 'force-dynamic'

export const GET = billingRoute(async (req, scope) => {
  const q = new URL(req.url).searchParams
  const kind = q.get('kind') || ''
  const from = q.get('from') || ''
  const to = q.get('to') || ''
  if (!(kind in DOCUMENT_KINDS)) throw new BillingError('ไม่รู้จักเอกสารชนิดนี้')
  if (![from, to].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) throw new BillingError('เลือกช่วงวันที่')
  return {
    rows: await billingRpc<DocumentRow[]>('billing_documents', {
      p_kind: kind, p_branches: readBranches(scope, q.get('branchId')), p_from: from, p_to: to,
    }),
  }
})
