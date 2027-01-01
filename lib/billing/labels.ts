// lib/billing/labels.ts — the one source of billing words, colours and links.

import type { PillTone } from '@/components/ui/pill'
import { bangkokToday } from '@/lib/format'
import type { BillSource, BillStatus, DocumentKind, PriceMode } from './types'

export const VAT_RATE = 7

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'เงินสด',
  bank_transfer: 'โอนเงิน',
  promptpay: 'PromptPay',
  credit_card: 'บัตรเครดิต',
  online: 'ชำระออนไลน์',
  cheque: 'เช็ค',
  // old rows
  transfer: 'โอนเงิน',
  credit: 'บัตรเครดิต',
}

export const PRICE_MODE_LABELS: Record<PriceMode, string> = {
  exclusive: 'ราคายังไม่รวม VAT',
  inclusive: 'ราคารวม VAT แล้ว',
  none: 'ไม่มี VAT',
}

export const WHT_OPTIONS = [
  { value: '0', label: 'ไม่หัก' },
  { value: '3', label: '3% (ค่าบริการ)' },
  { value: '1', label: '1%' },
  { value: '2', label: '2%' },
  { value: '5', label: '5%' },
]

/** what staff see; worked out from status + money + due date, never stored */
export type BillState = 'draft' | 'waiting' | 'partial' | 'overdue' | 'paid' | 'void'

export const BILL_STATES: Record<BillState, { label: string; tone: PillTone }> = {
  overdue: { label: 'เกินกำหนด', tone: 'red' },
  waiting: { label: 'รอชำระ', tone: 'amber' },
  partial: { label: 'จ่ายบางส่วน', tone: 'blue' },
  draft: { label: 'ร่าง', tone: 'gray' },
  paid: { label: 'ชำระครบ', tone: 'green' },
  void: { label: 'ยกเลิก', tone: 'gray' },
}

export function billState(b: { status: BillStatus; total: number; paid: number; dueDate: string | null }): BillState {
  if (b.status !== 'issued') return b.status
  if (b.paid >= b.total) return 'paid'
  if (b.dueDate && b.dueDate < bangkokToday()) return 'overdue'
  return b.paid > 0 ? 'partial' : 'waiting'
}

export const SOURCE_LINKS: Record<BillSource, (id: string) => string> = {
  bill: (id) => `/billing/${id}`,
  enrollment: (id) => `/enrollments/${id}`,
}

export const DOCUMENT_KINDS: Record<DocumentKind, { label: string; tone: PillTone }> = {
  'tax-invoice': { label: 'ใบกำกับภาษี', tone: 'blue' },
  receipt: { label: 'ใบเสร็จรับเงิน', tone: 'green' },
  'credit-note': { label: 'ใบลดหนี้', tone: 'red' },
  'refund-note': { label: 'ใบบันทึกคืนเงิน', tone: 'orange' },
}
