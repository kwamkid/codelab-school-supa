import { billingRoute, refundPayment } from '@/lib/server/billing'

export const dynamic = 'force-dynamic'

/** Give money back for a bill, a course or a trip: money row, credit/refund notes and balance are saved together. */
export const POST = billingRoute(async (req, scope) => refundPayment(scope, await req.json()))
