import { billingRoute, readBranches, saveQuotation, toQuotation } from '@/lib/server/billing'
import { restSelect } from '@/lib/supabase/rest'

export const dynamic = 'force-dynamic'

export const GET = billingRoute(async (req, scope) => {
  const branches = readBranches(scope, new URL(req.url).searchParams.get('branchId'))
  const rows = await restSelect('quotations', {
    select: '*,bills(bill_number)', order: 'created_at.desc', limit: '1000', ...(branches ? { branch_id: `in.(${branches.join(',')})` } : {}),
  })
  return { rows: rows.map(toQuotation) }
})

export const POST = billingRoute(async (req, scope) => saveQuotation(scope, await req.json(), null, null))
