// lib/billing/types.ts — shapes shared by the billing pages, the API and the print template.

export type PriceMode = 'exclusive' | 'inclusive' | 'none'
export type BillStatus = 'draft' | 'issued' | 'void'
/** where money is owed from: one adapter each in lib/server/billing.ts */
export type BillSource = 'bill' | 'enrollment'

export interface BillItem { description: string; qty: number; unit: string; unitPrice: number }

export interface BillCustomer {
  name: string
  taxId?: string | null
  branchLabel?: string | null
  address?: string | null
  contactName?: string | null
  phone?: string | null
  email?: string | null
}

export interface BillingContact extends BillCustomer {
  id: string
  creditDays: number
  priceMode: PriceMode
  whtRate: number
}

/** what the form edits and the API accepts */
export interface BillInput {
  invoiceCompanyId: string
  branchId: string
  contactId: string | null
  customer: BillCustomer
  title: string
  reference: string
  billDate: string
  dueDate: string | null
  items: BillItem[]
  priceMode: PriceMode
  discountAmount: number
  whtRate: number
  depositAmount: number
  note: string
}

export interface Bill extends BillInput {
  id: string
  billNumber: string | null
  subtotal: number
  netAmount: number
  vatAmount: number
  totalAmount: number
  paidAmount: number
  status: BillStatus
  voidReason: string | null
  revision: number
}

export interface BillPayment {
  id: string
  amount: number
  whtAmount: number
  method: string
  paidOn: string
  note: string | null
  status: 'active' | 'cancelled'
  cancelReason: string | null
  document: { kind: DocumentKind; id: string; number: string } | null
  creditNote: { id: string; number: string } | null
}

export interface BillHistoryRow { id: number; action: string; detail: Record<string, any>; actor: string | null; at: string }

export interface BillCompany { id: string; name: string; taxId: string | null; vat: boolean }
export interface BillBank { bankName: string; accountName: string; accountNumber: string }

export interface BillDetail {
  bill: Bill
  payments: BillPayment[]
  history: BillHistoryRow[]
  /** raw invoice_companies row, for the print template */
  company: Record<string, any>
  banks: BillBank[]
}

export interface BoardRow {
  source: BillSource
  id: string
  number: string | null
  customer: string
  phone: string | null
  detail: string | null
  branchId: string
  date: string
  dueDate: string | null
  total: number
  paid: number
  status: BillStatus
  /** bills only: fill the receive-money dialog */
  depositAmount: number
  netAmount: number
  whtRate: number
}

export type DocumentKind = 'tax-invoice' | 'receipt' | 'credit-note' | 'refund-note'

export interface DocumentRow {
  id: string
  number: string
  issuedAt: string
  customer: string
  phone: string | null
  taxId: string | null
  branchId: string
  companyId: string
  total: number
  vat: number
  status: string
  enrollmentId: string | null
  billId: string | null
  note: string | null
  replacedBy: string | null
  creditNotes: string | null
}
