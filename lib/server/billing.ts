// lib/server/billing.ts — server engine of the billing pages.
// Money always moves through the SQL functions of 20270101_billing.sql (payment + document + balance in one
// transaction). Taking or cancelling money works the same for every source; what differs sits in PAYMENT_SOURCES.

import { NextResponse } from 'next/server'
import { z } from 'zod'
import { bearer, requireStaffScope, type AdminScope } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { restSelect } from '@/lib/supabase/rest'
import { billTotals } from '@/lib/billing/totals'
import type { Bill, BillDetail, BillInput, BillPayment, BillSource, BillingContact } from '@/lib/billing/types'

export class BillingError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

/** Every billing route: staff who are not teachers, errors as readable Thai. */
export function billingRoute<C = unknown>(handler: (req: Request, scope: AdminScope, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    const scope = await requireStaffScope(bearer(req.headers.get('authorization')))
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })
    if (scope.role === 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    try {
      return NextResponse.json(await handler(req, scope, ctx))
    } catch (e) {
      if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: e.status })
      if (e instanceof z.ZodError) return NextResponse.json({ error: e.issues[0]?.message || 'ข้อมูลไม่ครบ' }, { status: 400 })
      console.error('[billing]', e)
      return NextResponse.json({ error: 'ระบบบิลทำรายการไม่สำเร็จ ลองอีกครั้ง' }, { status: 500 })
    }
  }
}

export async function billingRpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (createServiceClient() as any).rpc(fn, args)
  if (error) {
    // messages written for staff carry the BILL: prefix (see the migration)
    if (error.message?.startsWith('BILL:')) throw new BillingError(error.message.slice(5))
    throw new Error(`${fn}: ${error.message}`)
  }
  return data as T
}

export function assertBranch(scope: AdminScope, branchId: string) {
  if (scope.branchIds && !scope.branchIds.includes(branchId)) throw new BillingError('บิลนี้เป็นของสาขาที่คุณไม่ได้ดูแล', 403)
}

/** branches to read: the one picked in the top bar, never outside the person's own */
export function readBranches(scope: AdminScope, picked: string | null): string[] | null {
  if (picked) { assertBranch(scope, picked); return [picked] }
  return scope.branchIds ?? null
}

const uuid = z.string().uuid()
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ไม่ถูกต้อง')
const text = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || '')
const moneyField = z.coerce.number().finite().min(0).max(99_999_999)

const customerSchema = z.object({
  name: z.string().trim().min(1, 'ใส่ชื่อลูกค้า').max(200),
  taxId: z.string().trim().regex(/^(\d{13})?$/, 'เลขผู้เสียภาษีต้องมี 13 หลัก').nullish().transform((v) => v || null),
  branchLabel: text(100), address: text(500), contactName: text(120), phone: text(40), email: text(120),
})

const billSchema = z.object({
  invoiceCompanyId: uuid,
  branchId: uuid,
  contactId: uuid.nullable(),
  customer: customerSchema,
  title: text(200),
  reference: text(100),
  billDate: date,
  dueDate: date.nullable(),
  items: z.array(z.object({
    description: z.string().trim().min(1, 'ใส่ชื่อรายการให้ครบ').max(500),
    qty: z.coerce.number().positive('จำนวนต้องมากกว่า 0').max(1_000_000),
    unit: text(30),
    unitPrice: moneyField,
  })).min(1, 'ใส่อย่างน้อย 1 รายการ').max(100),
  priceMode: z.enum(['exclusive', 'inclusive', 'none']),
  discountAmount: moneyField,
  whtRate: z.coerce.number().min(0).max(15),
  depositAmount: moneyField,
  note: text(2000),
})

export const contactSchema = customerSchema.extend({
  id: uuid.optional(),
  creditDays: z.coerce.number().int().min(0).max(365),
  priceMode: z.enum(['exclusive', 'inclusive', 'none']),
  whtRate: z.coerce.number().min(0).max(15),
})

export const receiveSchema = z.object({
  source: z.enum(['bill', 'enrollment']),
  id: uuid,
  amount: moneyField.refine((n) => n > 0, 'ใส่ยอดเงินที่รับ'),
  whtAmount: moneyField.default(0),
  method: z.enum(['cash', 'bank_transfer', 'promptpay', 'credit_card', 'online', 'cheque']),
  paidOn: date,
  note: text(500),
})

export const cancelSchema = z.object({
  source: z.enum(['bill', 'enrollment']),
  paymentId: uuid,
  reason: z.string().trim().min(1, 'ใส่เหตุผล').max(300),
})

export async function saveBill(scope: AdminScope, body: unknown, id: string | null, revision: number | null) {
  const b = billSchema.parse(body) as BillInput
  assertBranch(scope, b.branchId)
  if (id) assertBranch(scope, (await getBillRow(id)).branch_id)
  if (b.dueDate && b.dueDate < b.billDate) throw new BillingError('วันครบกำหนดอยู่ก่อนวันที่บิล')
  const [company] = await restSelect('invoice_companies', { id: `eq.${b.invoiceCompanyId}`, select: 'is_vat_registered' })
  if (!company) throw new BillingError('ไม่พบบริษัทผู้ออกบิล')
  if (!company.is_vat_registered && b.priceMode !== 'none') throw new BillingError('บริษัทนี้ไม่ได้จด VAT ให้เลือก "ไม่มี VAT"')
  const t = billTotals(b)
  if (b.depositAmount > t.total) throw new BillingError('มัดจำมากกว่ายอดบิล')
  return billingRpc<{ id: string; revision: number }>('billing_save_bill', {
    p_id: id, p_revision: revision, p_admin: scope.adminId,
    p_data: {
      invoice_company_id: b.invoiceCompanyId, branch_id: b.branchId, contact_id: b.contactId, customer: b.customer, title: b.title || null,
      reference: b.reference || null, bill_date: b.billDate, due_date: b.dueDate, items: b.items, price_mode: b.priceMode,
      discount_amount: t.discount, subtotal: t.subtotal, net_amount: t.net, vat_amount: t.vat, total_amount: t.total,
      wht_rate: b.whtRate, deposit_amount: b.depositAmount, note: b.note || null,
    },
  })
}

export async function getBillRow(id: string): Promise<Record<string, any>> {
  if (!uuid.safeParse(id).success) throw new BillingError('ไม่พบบิลนี้', 404)
  const [row] = await restSelect('bills', { id: `eq.${id}`, select: '*' })
  if (!row) throw new BillingError('ไม่พบบิลนี้', 404)
  return row
}

function toBill(r: Record<string, any>): Bill {
  return {
    id: r.id, billNumber: r.bill_number, invoiceCompanyId: r.invoice_company_id, branchId: r.branch_id, contactId: r.contact_id, customer: r.customer,
    title: r.title || '', reference: r.reference || '', billDate: r.bill_date, dueDate: r.due_date, items: r.items, priceMode: r.price_mode,
    discountAmount: Number(r.discount_amount), subtotal: Number(r.subtotal), netAmount: Number(r.net_amount), vatAmount: Number(r.vat_amount),
    totalAmount: Number(r.total_amount), whtRate: Number(r.wht_rate), depositAmount: Number(r.deposit_amount), paidAmount: Number(r.paid_amount),
    status: r.status, note: r.note || '', voidReason: r.void_reason, revision: r.revision,
  }
}

export async function getBillDetail(scope: AdminScope, id: string): Promise<BillDetail> {
  const row = await getBillRow(id)
  assertBranch(scope, row.branch_id)
  const [payments, history, companies, settings, admins] = await Promise.all([
    restSelect('bill_payments', {
      bill_id: `eq.${id}`, order: 'created_at.asc',
      select: '*,tax_invoices(id,tax_invoice_number,status,voided_by_id),receipts(id,receipt_number),credit_notes(id,credit_note_number)',
    }),
    restSelect('bill_history', { bill_id: `eq.${id}`, order: 'id.desc', select: 'id,action,detail,actor_id,created_at' }),
    restSelect('invoice_companies', { id: `eq.${row.invoice_company_id}`, select: '*' }),
    restSelect('branch_payment_settings', { branch_id: `eq.${row.branch_id}`, select: 'bank_accounts' }),
    restSelect('admin_users', { select: 'id,display_name,nickname' }),
  ])
  const names = new Map(admins.map((a) => [a.id, a.nickname || a.display_name]))
  return {
    bill: toBill(row),
    payments: payments.map((p): BillPayment => ({
      id: p.id, amount: Number(p.amount), whtAmount: Number(p.wht_amount), method: p.method, paidOn: p.paid_on, note: p.note, status: p.status,
      cancelReason: p.cancel_reason,
      document: p.tax_invoices ? { kind: 'tax-invoice', id: p.tax_invoices.id, number: p.tax_invoices.tax_invoice_number }
        : p.receipts ? { kind: 'receipt', id: p.receipts.id, number: p.receipts.receipt_number } : null,
      creditNote: p.credit_notes ? { id: p.credit_notes.id, number: p.credit_notes.credit_note_number } : null,
    })),
    history: history.map((h) => ({ id: h.id, action: h.action, detail: h.detail, actor: names.get(h.actor_id) ?? null, at: h.created_at })),
    company: companies[0] ?? {},
    banks: settings[0]?.bank_accounts ?? [],
  }
}

interface PaymentSource {
  branchOf: (id: string) => Promise<string>
  branchOfPayment: (paymentId: string) => Promise<string>
  receive: (p: z.infer<typeof receiveSchema>, adminId: string) => Promise<any>
  cancel: (paymentId: string, reason: string, adminId: string) => Promise<any>
}

const one = async (table: string, id: string, select: string) => {
  const [row] = await restSelect(table, { id: `eq.${id}`, select })
  if (!row) throw new BillingError('ไม่พบรายการนี้', 404)
  return row
}

/** new kind of debt (trips, events …) = one entry here + its SQL pair */
const PAYMENT_SOURCES: Record<BillSource, PaymentSource> = {
  bill: {
    branchOf: async (id) => (await one('bills', id, 'branch_id')).branch_id,
    branchOfPayment: async (id) => (await one('bill_payments', id, 'bills(branch_id)')).bills.branch_id,
    receive: (p, admin) => billingRpc('billing_receive_bill', {
      p_bill: p.id, p_amount: p.amount, p_wht: p.whtAmount, p_method: p.method, p_paid_on: p.paidOn, p_note: p.note || null, p_admin: admin,
    }),
    cancel: (id, reason, admin) => billingRpc('billing_cancel_bill_payment', { p_payment: id, p_reason: reason, p_admin: admin }),
  },
  enrollment: {
    branchOf: async (id) => (await one('enrollments', id, 'branch_id')).branch_id,
    branchOfPayment: async (id) => (await one('payment_transactions', id, 'enrollments(branch_id)')).enrollments.branch_id,
    receive: (p, admin) => billingRpc('billing_receive_enrollment', {
      p_enrollment: p.id, p_amount: p.amount, p_method: p.method, p_paid_on: p.paidOn, p_note: p.note || null, p_admin: admin,
    }),
    cancel: (id, reason, admin) => billingRpc('billing_cancel_enrollment_payment', { p_payment: id, p_reason: reason, p_admin: admin }),
  },
}

export async function receivePayment(scope: AdminScope, body: unknown) {
  const p = receiveSchema.parse(body)
  const src = PAYMENT_SOURCES[p.source]
  assertBranch(scope, await src.branchOf(p.id))
  return src.receive(p, scope.adminId!)
}

export async function cancelPayment(scope: AdminScope, body: unknown) {
  const p = cancelSchema.parse(body)
  const src = PAYMENT_SOURCES[p.source]
  assertBranch(scope, await src.branchOfPayment(p.paymentId))
  return { document: await src.cancel(p.paymentId, p.reason, scope.adminId!) }
}

export function toContact(r: Record<string, any>): BillingContact {
  return {
    id: r.id, name: r.name, taxId: r.tax_id, branchLabel: r.branch_label, address: r.address, contactName: r.contact_name, phone: r.phone,
    email: r.email, creditDays: r.credit_days, priceMode: r.price_mode, whtRate: Number(r.wht_rate),
  }
}
