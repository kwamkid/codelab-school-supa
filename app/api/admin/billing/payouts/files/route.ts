import { billingRoute } from '@/lib/server/billing'
import { storePayoutFile } from '@/lib/server/payouts'

export const dynamic = 'force-dynamic'

export const POST = billingRoute(async (req) => storePayoutFile((await req.formData()).get('file')))
