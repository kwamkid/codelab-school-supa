// lib/server/payouts.ts — money we send abroad for an overseas trip (vex.trip_payouts). Never deleted: cancelled with a reason.

import { z } from 'zod'
import { BillingError, assertBranch } from '@/lib/server/billing'
import type { AdminScope } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { vexDb } from '@/lib/vex/supabase'
import { PAYOUT_CATEGORIES, PAYOUT_METHODS, PP36_STATES } from '@/lib/billing/labels'
import { bangkokToday } from '@/lib/format'
import type { Payout, PayoutFile, PayoutTrip, Pp36 } from '@/lib/billing/types'

const BUCKET = 'payout-files'
const FILE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }
const FILE_MAX = 10 * 1024 * 1024

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ไม่ถูกต้อง').nullable()
const text = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null)

const payoutSchema = z.object({
  id: z.string().uuid().optional(),
  tripId: z.string().uuid('เลือกทริป'),
  branchId: z.string().uuid('เลือกบริษัทที่จ่าย'),
  category: z.string().refine((c) => c in PAYOUT_CATEGORIES, 'เลือกประเภท'),
  payee: z.string().trim().min(1, 'ใส่ชื่อผู้รับเงิน').max(200),
  payeeBank: text(500), description: text(500),
  currency: z.string().regex(/^[A-Z]{3}$/, 'เลือกสกุลเงิน'),
  amount: z.coerce.number().positive('ใส่ยอดเงิน').max(999_999_999),
  fxRate: z.coerce.number().positive('ใส่เรตแลกเงิน').max(100_000),
  feeThb: z.coerce.number().min(0).max(1_000_000),
  status: z.enum(['planned', 'paid']),
  dueDate: day, paidOn: day,
  method: z.string().refine((m) => m in PAYOUT_METHODS, 'เลือกวิธีโอน'),
  reference: text(100),
  files: z.array(z.object({ path: z.string().regex(/^[\w-]+\.(jpg|png|webp|pdf)$/), name: z.string().max(200) })).max(10),
  note: text(1000),
  pp36: z.enum(Object.keys(PP36_STATES) as [Pp36, ...Pp36[]]),
  pp36FiledOn: day,
})

const ok = <T,>(r: { data: T; error: any }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

async function ownRow(scope: AdminScope, id: string): Promise<Record<string, any>> {
  const row = ok(await vexDb().from('trip_payouts').select('id, branch_id, status').eq('id', id).maybeSingle()) as any
  if (!row) throw new BillingError('ไม่พบรายการนี้', 404)
  assertBranch(scope, row.branch_id)
  return row
}

export async function listPayouts(branches: string[] | null, tripId: string | null): Promise<{ rows: Payout[]; trips: PayoutTrip[] }> {
  let q = vexDb().from('trip_payouts').select('*, trips(name)').order('created_at', { ascending: false }).limit(1000)
  if (tripId) q = q.eq('trip_id', tripId)
  if (branches) q = q.in('branch_id', branches)
  const [rows, trips] = await Promise.all([
    q.then(ok) as Promise<any[]>,
    vexDb().from('trips').select('id, name, country_code, currency, fx_rate').order('created_at', { ascending: false }).then(ok) as Promise<any[]>,
  ])
  const paths = rows.flatMap((r) => (r.files as PayoutFile[]).map((f) => f.path))
  const urls = new Map<string, string>()
  if (paths.length) {
    const { data } = await createServiceClient().storage.from(BUCKET).createSignedUrls(paths, 3600)
    for (const s of data || []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl)
  }
  return {
    trips: trips.map((t) => ({ ...t, fx_rate: Number(t.fx_rate) })),
    rows: rows.map((r): Payout => ({
      id: r.id, tripId: r.trip_id, tripName: r.trips?.name ?? '', branchId: r.branch_id, category: r.category, payee: r.payee, payeeBank: r.payee_bank || '',
      description: r.description || '', currency: r.currency, amount: Number(r.amount), fxRate: Number(r.fx_rate), feeThb: Number(r.fee_thb),
      totalThb: Number(r.total_thb), status: r.status, dueDate: r.due_date, paidOn: r.paid_on, method: r.method || 'swift', reference: r.reference || '',
      files: (r.files as PayoutFile[]).map((f) => ({ ...f, url: urls.get(f.path) ?? null })), note: r.note || '', pp36: r.pp36, pp36FiledOn: r.pp36_filed_on, cancelReason: r.cancel_reason,
    })),
  }
}

export async function savePayout(scope: AdminScope, body: unknown) {
  const p = payoutSchema.parse(body)
  assertBranch(scope, p.branchId)
  if (p.status === 'paid' && !p.paidOn) throw new BillingError('ใส่วันที่โอน')
  if (p.status === 'paid' && p.paidOn! > bangkokToday()) throw new BillingError('วันที่โอนเป็นวันในอนาคต')
  if (p.pp36 === 'filed' && p.status !== 'paid') throw new BillingError('ยื่น ภ.พ.36 ได้หลังโอนเงินแล้ว')
  if (p.pp36 === 'filed' && (!p.pp36FiledOn || p.pp36FiledOn > bangkokToday())) throw new BillingError('ใส่วันที่ยื่น ภ.พ.36 ให้ถูกต้อง')
  if (p.id && (await ownRow(scope, p.id)).status === 'cancelled') throw new BillingError('รายการนี้ยกเลิกแล้ว แก้ไม่ได้')
  const row = {
    trip_id: p.tripId, branch_id: p.branchId, category: p.category, payee: p.payee, payee_bank: p.payeeBank, description: p.description,
    currency: p.currency, amount: p.amount, fx_rate: p.fxRate, fee_thb: p.feeThb, status: p.status, due_date: p.dueDate,
    paid_on: p.status === 'paid' ? p.paidOn : null, method: p.method, reference: p.reference, files: p.files, note: p.note,
    pp36: p.pp36, pp36_filed_on: p.pp36 === 'filed' ? p.pp36FiledOn : null,
    updated_by: scope.adminId, updated_at: new Date().toISOString(),
  }
  const t = vexDb().from('trip_payouts')
  // a row cancelled by someone else meanwhile stays cancelled
  const saved = ok(await (p.id ? t.update(row).eq('id', p.id).neq('status', 'cancelled') : t.insert({ ...row, created_by: scope.adminId })).select('id').maybeSingle()) as any
  if (!saved) throw new BillingError('รายการนี้ยกเลิกแล้ว แก้ไม่ได้')
  return { id: saved.id as string }
}

export async function cancelPayout(scope: AdminScope, body: unknown) {
  const p = z.object({ id: z.string().uuid(), reason: z.string().trim().min(1, 'ใส่เหตุผล').max(300) }).parse(body)
  await ownRow(scope, p.id)
  ok(await vexDb().from('trip_payouts').update({
    status: 'cancelled', cancel_reason: p.reason, updated_by: scope.adminId, updated_at: new Date().toISOString(),
  }).eq('id', p.id))
  return { ok: true }
}

export async function storePayoutFile(file: unknown): Promise<PayoutFile> {
  if (!(file instanceof File)) throw new BillingError('ไม่พบไฟล์')
  const ext = FILE_TYPES[file.type]
  if (!ext) throw new BillingError('ใช้ได้เฉพาะรูปหรือ PDF')
  if (file.size > FILE_MAX) throw new BillingError('ไฟล์ต้องไม่เกิน 10 MB')
  const path = `${crypto.randomUUID()}.${ext}`
  const { error } = await createServiceClient().storage.from(BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type })
  if (error) throw new Error(error.message)
  const { data } = await createServiceClient().storage.from(BUCKET).createSignedUrl(path, 3600)
  return { path, name: file.name.slice(0, 200), url: data?.signedUrl ?? null }
}
