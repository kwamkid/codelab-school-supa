import { billingRoute, cancelPayment, receivePayment } from '@/lib/server/billing'

export const dynamic = 'force-dynamic'

/** Take money for a bill or a course: payment, document and balance are saved together. */
export const POST = billingRoute(async (req, scope) => receivePayment(scope, await req.json()))

/** Cancel a payment: same month = its document is voided, later = credit note. */
export const DELETE = billingRoute(async (req, scope) => cancelPayment(scope, await req.json()))
