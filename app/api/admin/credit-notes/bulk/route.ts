import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { requireStaff, bearer } from '@/lib/server/admin-auth'

export const dynamic = 'force-dynamic'

// POST - Get multiple credit notes with company, branch, and original invoice data (for bulk printing)
export async function POST(request: NextRequest) {
  const auth = await requireStaff(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  if (auth.role === 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { ids } = await request.json()

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: 'ids array is required' }, { status: 400 })
  }

  if (ids.length > 100) {
    return NextResponse.json({ error: 'Maximum 100 credit notes at a time' }, { status: 400 })
  }

  const supabase = createServiceClient()

  // Get all credit notes
  const { data: creditNotes, error: cnError } = await (supabase as any)
    .from('credit_notes')
    .select('*')
    .in('id', ids)

  if (cnError) {
    return NextResponse.json({ error: cnError.message }, { status: 500 })
  }

  if (!creditNotes || creditNotes.length === 0) {
    return NextResponse.json({ results: [] })
  }

  // Get unique company IDs, branch IDs, and original invoice IDs
  const companyIds = [...new Set(creditNotes.map((cn: any) => cn.invoice_company_id))]
  const branchIds = [...new Set(creditNotes.map((cn: any) => cn.branch_id))]
  const taxInvoiceIds = [...new Set(
    creditNotes
      .map((cn: any) => cn.tax_invoice_id)
      .filter(Boolean)
  )]

  // Fetch companies, branches, and tax invoices in parallel
  const promises: Promise<any>[] = [
    (supabase as any)
      .from('invoice_companies')
      .select('*')
      .in('id', companyIds),
    (supabase as any)
      .from('branches')
      .select('id, name, address, phone')
      .in('id', branchIds),
  ]

  if (taxInvoiceIds.length > 0) {
    promises.push(
      (supabase as any)
        .from('tax_invoices')
        .select('id, tax_invoice_number, issued_at')
        .in('id', taxInvoiceIds)
    )
  }

  const receiptIds = [...new Set(creditNotes.map((cn: any) => cn.receipt_id).filter(Boolean))]
  const [[companiesRes, branchesRes, taxInvoicesRes], receiptsRes] = await Promise.all([
    Promise.all(promises),
    receiptIds.length ? (supabase as any).from('receipts').select('id, receipt_number, issued_at, created_at').in('id', receiptIds) : { data: [] },
  ])
  const receiptsMap = new Map((receiptsRes.data || []).map((r: any) => [r.id, { id: r.id, invoice_number: r.receipt_number, issued_at: r.issued_at || r.created_at }]))

  const companiesMap = new Map(
    (companiesRes.data || []).map((c: any) => [c.id, c])
  )
  const branchesMap = new Map(
    (branchesRes.data || []).map((b: any) => [b.id, b])
  )
  const invoicesMap = new Map(
    (taxInvoicesRes?.data || []).map((ti: any) => [ti.id, {
      id: ti.id,
      invoice_number: ti.tax_invoice_number,
      issued_at: ti.issued_at,
    }])
  )

  // Build results preserving input order
  const cnMap = new Map(creditNotes.map((cn: any) => [cn.id, cn]))
  const results = ids
    .map((id: string) => {
      const creditNote = cnMap.get(id) as any
      if (!creditNote) return null
      return {
        creditNote,
        company: companiesMap.get(creditNote.invoice_company_id) || null,
        branch: branchesMap.get(creditNote.branch_id) || null,
        originalInvoice: creditNote.tax_invoice_id
          ? invoicesMap.get(creditNote.tax_invoice_id) || null
          : receiptsMap.get(creditNote.receipt_id) || null,
      }
    })
    .filter(Boolean)

  return NextResponse.json({ results })
}
