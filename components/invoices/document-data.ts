// components/invoices/document-data.ts — the ONE mapping from saved papers to the print template.
// Used for one paper, many papers at once, and bills. Money and labels are never mapped anywhere else.

import { formatDate } from '@/lib/utils'
import { thaiDateLabel } from '@/lib/format'
import { authFetch } from '@/lib/auth-fetch'
import { PAYMENT_METHOD_LABELS } from '@/lib/billing/labels'
import { lineTotal } from '@/lib/billing/totals'
import type { BillDetail, BillInput, DocumentKind, QuotationDetail } from '@/lib/billing/types'
import { formatAddress, generateDocumentHTML, openPrintWindow, type DocumentData } from './document-template'

const sumItems = (items: DocumentData['items']) => items.reduce((s, i) => s + (Number(i.amount) || 0), 0)

const companyBlock = (company: any, branchName?: string | null, logoSvg?: string): DocumentData['company'] => ({
  name: company.name || '-',
  logoSvg,
  address: formatAddress(company.address) || undefined,
  taxId: company.tax_id || undefined,
  phone: company.phone || undefined,
  email: company.email || undefined,
  branchName: branchName || undefined,
})

const person = (d: any, prefix: 'customer' | 'billing') => ({
  name: d[`${prefix}_name`] || d.customer_name,
  address: formatAddress(d[`${prefix}_address`]) || undefined,
  taxId: d[`${prefix}_tax_id`] || undefined,
})

const PAPER_TITLES: Record<string, string> = {
  'tax-invoice': 'ใบกำกับภาษี / Tax Invoice',
  'tax-invoice-receipt': 'ใบกำกับภาษี/ใบเสร็จรับเงิน',
  receipt: 'ใบเสร็จรับเงิน / Receipt',
}

const DEPOSIT_TITLES = { taxed: 'ใบรับเงินมัดจำ/ใบกำกับภาษี', plain: 'ใบรับเงินมัดจำ / Deposit Receipt' }

/** receipt · tax invoice · tax invoice/receipt — rows of /api/admin/invoices */
export function receiptDocument(r: any, logoSvg?: string): DocumentData {
  const { invoice, company, branch, enrollment, paymentSnapshot, referenceInvoice } = r
  const type: string = r.documentType || 'receipt'
  const isTax = type !== 'receipt'
  const total = Number(invoice.total_amount) || 0
  const vat = Number(invoice.vat_amount) || 0
  const discount = Number(invoice.discount_amount) || 0
  const items = (invoice.items || []).map((i: any) => ({
    description: i.description || i.className, studentName: i.studentName, qty: i.qty, unit: i.unit, unitPrice: i.unitPrice, amount: i.amount,
  }))
  return {
    documentType: type as DocumentData['documentType'],
    documentTitle: invoice.is_deposit ? DEPOSIT_TITLES[isTax ? 'taxed' : 'plain'] : PAPER_TITLES[type] || PAPER_TITLES.receipt,
    voided: invoice.status === 'void',
    company: companyBlock(company, branch?.name, logoSvg),
    documentNumber: invoice.invoice_number,
    documentDate: formatDate(invoice.issued_at || invoice.created_at, 'long'),
    reference: type === 'tax-invoice' && referenceInvoice ? {
      label: 'เอกสารอ้างอิง / Reference Document', number: referenceInvoice.invoice_number,
      date: formatDate(referenceInvoice.issued_at || referenceInvoice.created_at, 'long'),
    } : undefined,
    customer: person(invoice, 'customer'),
    billing: isTax ? { ...person(invoice, 'billing'), branch: invoice.billing_company_branch || undefined } : undefined,
    items,
    summary: {
      subtotal: items.length ? sumItems(items) : total + discount,
      discount: discount > 0 ? {
        label: `ส่วนลด / Discount${invoice.discount_type === 'percentage' ? ` (${invoice.discount_value}%)` : ''}`, amount: discount,
      } : undefined,
      vatBreakdown: isTax || (company.is_vat_registered && vat > 0) ? { priceBeforeVat: total - vat, vatAmount: vat } : undefined,
      total,
      totalLabel: 'ยอดสุทธิ / Total',
    },
    payment: {
      method: PAYMENT_METHOD_LABELS[invoice.payment_method] || invoice.payment_method || '-',
      paidAmount: Number(invoice.paid_amount) || 0,
      remainingBefore: paymentSnapshot?.remainingBefore ?? undefined,
      remainingAfter: paymentSnapshot?.remainingAfter ?? undefined,
      enrollmentTotal: enrollment?.final_price || undefined,
    },
    signatures: { left: { label: 'ผู้รับเงิน / Receiver' }, right: { label: 'ผู้จ่ายเงิน / Payer' } },
  }
}

/** credit note · refund note — rows of /api/admin/credit-notes */
export function creditNoteDocument(r: any, logoSvg?: string): DocumentData {
  const { creditNote: n, company, branch, originalInvoice } = r
  const isRefund = n.document_type === 'refund-note'
  const total = Number(n.refund_amount) || 0
  const vat = Number(n.vat_amount) || 0
  // a credit note must say the value on the original paper, the correct value and the difference (before VAT)
  const value = !isRefund && n.items?.[0]?.before != null ? n.items[0] : null
  // an earlier credit note on the same paper: its own line, or the three numbers would not add up
  const earlier = value ? Math.round((Number(value.before) - Number(value.after) - (total - vat)) * 100) / 100 : 0
  const showBilling = !isRefund && (n.billing_tax_id || n.billing_type === 'company')
  return {
    documentType: isRefund ? 'refund-note' : vat > 0 ? 'credit-note-tax' : 'credit-note',
    documentTitle: isRefund ? 'ใบบันทึกคืนเงิน / Refund Note' : vat > 0 ? 'ใบลดหนี้/ใบกำกับภาษี' : 'ใบลดหนี้ / Credit Note',
    voided: n.status === 'void',
    company: companyBlock(company, branch?.name, logoSvg),
    documentNumber: n.credit_note_number,
    documentDate: formatDate(n.issued_date || n.created_at, 'long'),
    reference: originalInvoice ? {
      label: isRefund ? 'ใบเสร็จอ้างอิง / Reference Receipt' : 'เอกสารอ้างอิง / Reference Document',
      number: originalInvoice.invoice_number, date: formatDate(originalInvoice.issued_at, 'long'),
      values: value ? [
        ['มูลค่าตามใบกำกับเดิม', Number(value.before)],
        ...(earlier > 0 ? [['ลดหนี้ไปแล้ว', earlier] as [string, number]] : []),
        ['มูลค่าที่ถูกต้อง', Number(value.after)], ['ผลต่าง', total - vat],
      ] : undefined,
    } : undefined,
    customer: person(n, 'customer'),
    billing: showBilling ? { ...person(n, 'billing'), branch: n.billing_company_branch || undefined } : undefined,
    items: (n.items || []).map((i: any) => ({ description: i.description, amount: i.amount })),
    summary: {
      subtotal: total,
      vatBreakdown: vat > 0 ? { priceBeforeVat: total - vat, vatAmount: vat } : undefined,
      total,
      totalLabel: 'ยอดคืนสุทธิ / Total Refund',
    },
    reason: n.reason,
    signatures: { left: { label: isRefund ? 'ผู้ออกเอกสาร / Issuer' : 'ผู้ออกใบลดหนี้ / Issuer' }, right: { label: 'ผู้รับเงินคืน / Recipient' } },
  }
}

/** what a bill and a quotation print the same way */
function tradeDocument(
  paper: BillInput & { subtotal: number; netAmount: number; vatAmount: number; totalAmount: number }, company: any, logoSvg?: string,
): Omit<DocumentData, 'documentType' | 'documentTitle' | 'documentNumber' | 'signatures'> {
  const c = paper.customer
  return {
    company: companyBlock(company, company.branch_label, logoSvg),
    documentDate: thaiDateLabel(paper.billDate),
    subject: paper.title || undefined,
    customer: {
      name: c.name, address: c.address || undefined, taxId: c.taxId || undefined, phone: [c.contactName, c.phone].filter(Boolean).join(' · ') || undefined,
    },
    billing: { name: c.name, branch: c.branchLabel || undefined },
    items: paper.items.map((i) => ({ description: i.description, qty: i.qty, unit: i.unit, unitPrice: i.unitPrice, amount: lineTotal(i) })),
    summary: {
      subtotal: paper.subtotal,
      discount: paper.discountAmount > 0 ? { label: 'ส่วนลด / Discount', amount: paper.discountAmount } : undefined,
      vatBreakdown: paper.priceMode !== 'none' ? { priceBeforeVat: paper.netAmount, vatAmount: paper.vatAmount } : undefined,
      total: paper.totalAmount,
      totalLabel: 'ยอดรวมทั้งสิ้น / Total',
    },
    note: paper.note || undefined,
  }
}

const infoRows = (rows: [label: string, value: string | null | undefined][]) => rows.flatMap(([label, value]) => (value ? [{ label, value }] : []))

/** the bill we send to a school or company */
export function billDocument({ bill, company, banks }: BillDetail, logoSvg?: string): DocumentData {
  const wht = Math.round(bill.netAmount * bill.whtRate) / 100
  const base = tradeDocument(bill, company, logoSvg)
  return {
    ...base,
    documentType: 'bill',
    documentTitle: 'ใบแจ้งหนี้/ใบวางบิล',
    draft: bill.status === 'draft',
    voided: bill.status === 'void',
    documentNumber: bill.billNumber || 'ร่าง',
    infoRows: infoRows([['ครบกำหนด', bill.dueDate && thaiDateLabel(bill.dueDate)], ['อ้างอิง', bill.reference]]),
    summary: {
      ...base.summary,
      after: [
        ...(bill.paidAmount > 0 ? [{ label: 'ชำระแล้ว', amount: bill.paidAmount }, { label: 'คงเหลือ', amount: bill.totalAmount - bill.paidAmount }]
          : bill.depositAmount > 0 ? [{ label: 'มัดจำที่ต้องชำระก่อน', amount: bill.depositAmount }] : []),
        ...(wht > 0 && bill.paidAmount === 0 ? [
          { label: `หัก ณ ที่จ่าย ${bill.whtRate}%`, amount: wht }, { label: 'ยอดโอนสุทธิ', amount: bill.totalAmount - wht },
        ] : []),
      ],
    },
    banks,
    signatures: { left: { label: 'ผู้วางบิล / Issued by' }, right: { label: 'ผู้รับวางบิล / Received by' } },
  }
}

export function quotationDocument({ quotation: q, company }: QuotationDetail, logoSvg?: string): DocumentData {
  const base = tradeDocument(q, company, logoSvg)
  return {
    ...base,
    documentType: 'quotation',
    documentTitle: 'ใบเสนอราคา / Quotation',
    voided: q.status === 'void',
    documentNumber: q.number,
    infoRows: infoRows([['ใช้ได้ถึง', q.dueDate && thaiDateLabel(q.dueDate)], ['อ้างอิง', q.reference]]),
    summary: { ...base.summary, after: q.depositAmount > 0 ? [{ label: 'มัดจำก่อนเริ่มงาน', amount: q.depositAmount }] : [] },
    signatures: { left: { label: 'ผู้เสนอราคา / Quoted by' }, right: { label: 'ผู้อนุมัติสั่งซื้อ / Approved by' } },
  }
}

async function loadLogo(): Promise<string | undefined> {
  try {
    const res = await fetch('/logo.svg')
    return res.ok ? await res.text() : undefined
  } catch { return undefined }
}

async function adminJson(url: string, init?: RequestInit) {
  const res = await authFetch(url, init)
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(json?.error || 'โหลดเอกสารไม่สำเร็จ')
  return json
}

interface PaperSource { path: string; map: (row: any, logo?: string) => DocumentData }
const RECEIPTS: PaperSource = { path: '/api/admin/invoices', map: receiptDocument }
const CREDIT_NOTES: PaperSource = { path: '/api/admin/credit-notes', map: creditNoteDocument }
const PAPER_SOURCES: Record<DocumentKind, PaperSource> = {
  receipt: RECEIPTS, 'tax-invoice': RECEIPTS, deposit: RECEIPTS, 'credit-note': CREDIT_NOTES, 'refund-note': CREDIT_NOTES,
}

/** server limit per request */
const CHUNK = 100

/** Print one or many issued papers of the same kind (one print window). */
export async function printDocuments(kind: DocumentKind, ids: string[]) {
  const { path, map } = PAPER_SOURCES[kind]
  const logoP = loadLogo()
  const rows: any[] = []
  if (ids.length === 1) rows.push(await adminJson(`${path}/${ids[0]}`))
  else for (let i = 0; i < ids.length; i += CHUNK) {
    const { results } = await adminJson(`${path}/bulk`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: ids.slice(i, i + CHUNK) }),
    })
    rows.push(...results)
  }
  const logo = await logoP
  const docs = rows.filter((r) => r.company).map((r) => map(r, logo))
  if (!docs.length) throw new Error('ไม่พบเอกสาร')
  openPrintWindow(docs.length === 1 ? `${docs[0].documentTitle} ${docs[0].documentNumber}` : `${docs[0].documentTitle} ${docs.length} ใบ`,
    docs.map(generateDocumentHTML).join(''))
}

async function printOne(make: (logo?: string) => DocumentData) {
  const doc = make(await loadLogo())
  openPrintWindow(`${doc.documentTitle} ${doc.documentNumber}`, generateDocumentHTML(doc))
}
export const printBill = (detail: BillDetail) => printOne((logo) => billDocument(detail, logo))
export const printQuotation = (detail: QuotationDetail) => printOne((logo) => quotationDocument(detail, logo))
