// lib/billing/api.ts — browser calls of the billing pages. Errors come back as Thai text ready for a toast.

import { authFetch } from '@/lib/auth-fetch'
import type { BillInput, BillSource, BillingContact, DocumentKind, PaidKind, PayoutFile, PayoutInput, QuotationStatus } from './types'

const BASE = '/api/admin/billing'

async function call<T>(path: string, method: string, body: unknown): Promise<T> {
  const res = await authFetch(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(json?.error || 'ทำรายการไม่สำเร็จ')
  return json as T
}

export interface ReceivedPayment { paymentId: string; document: { kind: DocumentKind; id: string; number: string } | null }
export type CancelledDocument = { kind: 'void' | 'credit-note'; id?: string; number: string } | null

/** kind null = money that had no paper (old courses) */
export interface RefundDocument { amount: number; kind: DocumentKind | null; id: string | null; number: string | null }

export const createBill = (bill: BillInput, issue: boolean) => call<{ id: string }>('/bills', 'POST', { ...bill, issue })
/** bill + money + paper in one go */
export const createPaid = (bill: BillInput, payment: { kind: PaidKind; method: string }) => call<{ id: string } & ReceivedPayment>('/bills', 'POST', { ...bill, payment })
export const createQuotation = (q: BillInput) => call<{ id: string; number: string }>('/quotations', 'POST', q)
export const updateQuotation = (id: string, revision: number, q: BillInput) => call<{ id: string; number: string }>(`/quotations/${id}`, 'PUT', { ...q, revision })
export const setQuotationStatus = (id: string, status: Exclude<QuotationStatus, 'accepted'>, reason = '') => call(`/quotations/${id}`, 'POST', { action: 'status', status, reason })
/** draft bill with the same content */
export const quotationToBill = (id: string) => call<{ id: string }>(`/quotations/${id}`, 'POST', { action: 'bill' })
export const savePayout = (p: PayoutInput & { id?: string }) => call<{ id: string }>('/payouts', 'POST', p)
export const cancelPayout = (id: string, reason: string) => call('/payouts', 'DELETE', { id, reason })
export async function uploadPayoutFile(file: File): Promise<PayoutFile> {
  const body = new FormData()
  body.append('file', file)
  const res = await authFetch(`${BASE}/payouts/files`, { method: 'POST', body })
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(json?.error || 'อัปโหลดไม่สำเร็จ')
  return json
}
export const updateBill = (id: string, revision: number, bill: BillInput, issue: boolean) => call<{ id: string }>(`/bills/${id}`, 'PUT', { ...bill, revision, issue })
export const issueBill = (id: string) => call<{ number: string }>(`/bills/${id}`, 'POST', { action: 'issue' })
export const voidBill = (id: string, reason: string) => call(`/bills/${id}`, 'POST', { action: 'void', reason })
export const receivePayment = (p: { source: BillSource; id: string; amount: number; whtAmount: number; method: string; paidOn: string; note: string; deposit: boolean }) =>
  call<ReceivedPayment>('/payments', 'POST', p)
export const cancelPayment = (source: BillSource, paymentId: string, reason: string) =>
  call<{ document: CancelledDocument }>('/payments', 'DELETE', { source, paymentId, reason })
export const refundPayment = (p: { source: BillSource; id: string; amount: number; method: string; paidOn: string; reason: string; close: boolean }) =>
  call<{ documents: RefundDocument[] }>('/refunds', 'POST', p)
export const saveContact = (c: Omit<BillingContact, 'id'> & { id?: string }) => call<BillingContact>('/contacts', 'POST', c)

/** what happened to the paper, in words */
export const cancelledText = (d: CancelledDocument) =>
  !d ? 'ยกเลิกรายการรับเงินแล้ว' : d.kind === 'void' ? `ยกเลิกรายการรับเงินและเอกสาร ${d.number} แล้ว` : `ยกเลิกรายการรับเงินแล้ว ออกใบลดหนี้ ${d.number} ให้`
