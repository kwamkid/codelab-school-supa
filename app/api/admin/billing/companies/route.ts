import { billingRoute, companyOptions } from '@/lib/server/billing'

export const dynamic = 'force-dynamic'

/** Companies (and their branches) this person may see and issue papers for. */
export const GET = billingRoute((_req, scope) => companyOptions(scope))
