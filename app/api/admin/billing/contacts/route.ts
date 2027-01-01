import { billingRoute, contactSchema, toContact } from '@/lib/server/billing'
import { restSelect } from '@/lib/supabase/rest'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** Form data in one trip: customers + issuing companies + which company each branch uses. */
export const GET = billingRoute(async () => {
  const [contacts, companies, branches] = await Promise.all([
    restSelect('billing_contacts', { is_active: 'eq.true', order: 'name.asc', select: '*' }),
    restSelect('invoice_companies', { is_active: 'eq.true', order: 'name.asc', select: 'id,name,tax_id,is_vat_registered' }),
    restSelect('branches', { is_active: 'eq.true', order: 'name.asc', select: 'id,name,invoice_company_id' }),
  ])
  return {
    contacts: contacts.map(toContact),
    companies: companies.map((c) => ({ id: c.id, name: c.name.trim(), taxId: c.tax_id, vat: c.is_vat_registered })),
    branches: branches.map((b) => ({ id: b.id, name: b.name, companyId: b.invoice_company_id })),
  }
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
