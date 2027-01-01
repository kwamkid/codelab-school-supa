// lib/billing/labels.ts — the one source of billing words, colours and links.

import type { PillTone } from '@/components/ui/pill'
import { bangkokToday } from '@/lib/format'
import type { BillSource, BillStatus, DocumentKind, FormKind, PayoutStatus, Pp36, PriceMode, QuotationStatus } from './types'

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

export const SOURCE_LINKS: Record<BillSource, (r: { id: string; tripId?: string | null }) => string> = {
  bill: (r) => `/billing/${r.id}`,
  enrollment: (r) => `/enrollments/${r.id}`,
  trip: (r) => `/vexteam/trips/${r.tripId}`,
}

/** what stands in the number column when a source has no bill number */
export const SOURCE_PILLS: Record<BillSource, { label: string; tone: PillTone } | null> = {
  bill: null,
  enrollment: { label: 'ค่าเรียน', tone: 'violet' },
  trip: { label: 'ทริปแข่ง', tone: 'blue' },
}

export const DOCUMENT_KINDS: Record<DocumentKind, { label: string; tone: PillTone }> = {
  'tax-invoice': { label: 'ใบกำกับภาษี', tone: 'blue' },
  receipt: { label: 'ใบเสร็จรับเงิน', tone: 'green' },
  deposit: { label: 'ใบมัดจำ', tone: 'amber' },
  'credit-note': { label: 'ใบลดหนี้', tone: 'red' },
  'refund-note': { label: 'ใบบันทึกคืนเงิน', tone: 'orange' },
}

export type QuotationState = QuotationStatus | 'expired'
export const QUOTATION_STATES: Record<QuotationState, { label: string; tone: PillTone }> = {
  open: { label: 'รอลูกค้าตอบ', tone: 'amber' },
  expired: { label: 'เลยวันที่ใช้ได้', tone: 'red' },
  accepted: { label: 'เปิดบิลแล้ว', tone: 'green' },
  rejected: { label: 'ลูกค้าไม่ตกลง', tone: 'gray' },
  void: { label: 'ยกเลิก', tone: 'gray' },
}
export const quotationState = (q: { status: QuotationStatus; dueDate: string | null }): QuotationState =>
  q.status === 'open' && q.dueDate && q.dueDate < bangkokToday() ? 'expired' : q.status

export interface FormKindConfig {
  title: string
  noun: string
  dateLabel: string
  /** null = no second date */
  dueLabel: string | null
  submit: string
  back: string
  depositLabel: string
  /** takes money now: the whole amount, or only the deposit */
  pays?: 'full' | 'deposit'
  /** needed = VAT companies only · never = no VAT on this paper */
  vat?: 'needed' | 'never'
}

/** new paper in the form = one row here */
export const FORM_KINDS: Record<FormKind, FormKindConfig> = {
  bill: {
    title: 'เปิดบิล', noun: 'บิล', dateLabel: 'วันที่บิล', dueLabel: 'ครบกำหนดชำระ', submit: 'ออกบิล', back: '/billing', depositLabel: 'มัดจำก่อนเริ่มงาน',
  },
  quotation: {
    title: 'สร้างใบเสนอราคา', noun: 'ใบเสนอราคา', dateLabel: 'วันที่เสนอราคา', dueLabel: 'ใช้ได้ถึง', submit: 'บันทึกใบเสนอราคา', back: '/billing/quotations',
    depositLabel: 'มัดจำก่อนเริ่มงาน',
  },
  'tax-invoice': {
    title: 'ออกใบกำกับภาษี', noun: 'ใบกำกับภาษี', dateLabel: 'วันที่รับเงิน', dueLabel: null, submit: 'รับเงินและออกใบกำกับภาษี',
    back: '/billing/documents/tax-invoice', depositLabel: '', pays: 'full', vat: 'needed',
  },
  receipt: {
    title: 'ออกใบเสร็จรับเงิน', noun: 'ใบเสร็จ', dateLabel: 'วันที่รับเงิน', dueLabel: null, submit: 'รับเงินและออกใบเสร็จ',
    back: '/billing/documents/receipt', depositLabel: '', pays: 'full', vat: 'never',
  },
  deposit: {
    title: 'ออกใบมัดจำ', noun: 'ใบมัดจำ', dateLabel: 'วันที่รับมัดจำ', dueLabel: 'กำหนดชำระส่วนที่เหลือ', submit: 'รับมัดจำและออกใบมัดจำ',
    back: '/billing/documents/deposit', depositLabel: 'ยอดมัดจำที่รับ', pays: 'deposit',
  },
}

export const PAYOUT_STATES: Record<PayoutStatus, { label: string; tone: PillTone }> = {
  planned: { label: 'รอโอน', tone: 'amber' },
  paid: { label: 'โอนแล้ว', tone: 'green' },
  cancelled: { label: 'ยกเลิก', tone: 'gray' },
}
export const PP36_STATES: Record<Pp36, { label: string; tone: PillTone }> = {
  undecided: { label: 'รอบัญชีดู', tone: 'gray' },
  needed: { label: 'ต้องยื่น', tone: 'amber' },
  filed: { label: 'ยื่นแล้ว', tone: 'green' },
  not_needed: { label: 'ไม่ต้องยื่น', tone: 'gray' },
}
/** VAT of one transfer, on its baht value without the bank fee */
export const pp36Vat = (p: { amount: number; fxRate: number }) => Math.round(Math.round(p.amount * p.fxRate * 100) * VAT_RATE / 100) / 100
export const PAYOUT_CATEGORIES: Record<string, string> = {
  entry_fee: 'ค่าสมัครแข่ง', hotel: 'โรงแรม', transport: 'รถรับส่ง', ticket: 'ตั๋วเดินทาง', food: 'อาหาร', insurance: 'ประกันและวีซ่า', other: 'อื่น ๆ',
}
export const PAYOUT_METHODS: Record<string, string> = {
  swift: 'โอนต่างประเทศ (SWIFT)', app: 'แอปโอนเงิน', credit_card: 'บัตรเครดิต', cash: 'เงินสด',
}
/** currency offered first for a trip to this country */
export const COUNTRY_CURRENCY: Record<string, string> = {
  CN: 'CNY', KR: 'KRW', JP: 'JPY', US: 'USD', SG: 'SGD', HK: 'HKD', TW: 'TWD', MY: 'MYR', GB: 'GBP', AU: 'AUD', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR',
}
