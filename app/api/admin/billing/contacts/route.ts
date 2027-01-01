import { billingRoute, companyOptions, contactSchema, toContact } from '@/lib/server/billing'
import { restSelect } from '@/lib/supabase/rest'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** Form data in one trip: customers + the companies and branches this person may issue papers for. */
export const GET = billingRoute(async (_req, scope) => {
  const [contacts, options] = await Promise.all([
    restSelect('billing_contacts', { is_active: 'eq.true', order: 'name.asc', select: '*' }),
    companyOptions(scope),
  ])
  return { contacts: contacts.map(toContact), ...options }
})

/** Add, or edit when `id` is given. Bills already made keep the details printed on them. */
export const POST = billingRoute(async (req, scope) => {
  const c = contactSchema.parse(await req.json())
  const row = {
    name: c.name, tax_id: c.taxId, branch_label: c.branchLabel || null, address: c.address || null, contact_name: c.contactName || null,
    phone: c.phone || null, email: c.email || null, credit_days: c.creditDays, price_mode: c.priceMode, wht_rate: c.whtRate,
    updated_at: new Date().toISOString(),
  }
  const table = (createServiceClient() as any).from('billing_contacts')
  const { data, error } = await (c.id ? table.update(row).eq('id', c.id) : table.insert({ ...row, created_by: scope.adminId })).select('*').single()
  if (error) throw new Error(error.message)
  return toContact(data)
})
