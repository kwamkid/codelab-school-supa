// lib/billing/types.ts — shapes shared by the billing pages, the API and the print template.

export type PriceMode = 'exclusive' | 'inclusive' | 'none'
export type BillStatus = 'draft' | 'issued' | 'void'
/** where money is owed from: one adapter each in lib/server/billing.ts */
export type BillSource = 'bill' | 'enrollment' | 'trip'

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
  refundedAmount: number
  status: BillStatus
  voidReason: string | null
  revision: number
}

/** open = waiting for the customer's answer; "expired" is worked out from dueDate (= valid until) */
export type QuotationStatus = 'open' | 'accepted' | 'rejected' | 'void'

/** same content as a bill: billDate = quotation date · dueDate = valid until */
export interface Quotation extends BillInput {
  id: string
  number: string
  subtotal: number
  netAmount: number
  vatAmount: number
  totalAmount: number
  status: QuotationStatus
  statusReason: string | null
  billId: string | null
  billNumber: string | null
  revision: number
}

/** what a form can make: bill and quotation are papers to send; the other three take money and issue the paper at once */
export type FormKind = 'bill' | 'quotation' | 'tax-invoice' | 'receipt' | 'deposit'
export type PaidKind = Extract<FormKind, 'tax-invoice' | 'receipt' | 'deposit'>

export interface BillPayment {
  id: string
  kind: 'payment' | 'refund'
  amount: number
  whtAmount: number
  method: string
  paidOn: string
  note: string | null
  status: 'active' | 'cancelled'
  cancelReason: string | null
  isDeposit: boolean
  document: { kind: DocumentKind; id: string; number: string } | null
  creditNote: { kind: DocumentKind; id: string; number: string } | null
}

export interface BillHistoryRow { id: number; action: string; detail: Record<string, any>; actor: string | null; at: string }

/** companies of the branches this person looks after */
export interface CompanyOptions { companies: BillCompany[]; branches: { id: string; name: string; companyId: string | null }[] }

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

export interface QuotationDetail {
  quotation: Quotation
  history: BillHistoryRow[]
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
  /** trips only: the page to open */
  tripId: string | null
}

/** 'deposit' = tax invoices + receipts issued for a deposit */
export type DocumentKind = 'tax-invoice' | 'receipt' | 'deposit' | 'credit-note' | 'refund-note'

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
  isDeposit: boolean
  tripId: string | null
}

// ── Money sent abroad for a trip ────────────────────────────────────────────
export type PayoutStatus = 'planned' | 'paid' | 'cancelled'
/** VAT we file ourselves for a service bought from abroad */
export type Pp36 = 'undecided' | 'needed' | 'filed' | 'not_needed'
export interface PayoutFile { path: string; name: string; url?: string | null }
export interface PayoutInput {
  tripId: string
  branchId: string
  category: string
  payee: string
  payeeBank: string
  description: string
  currency: string
  amount: number
  fxRate: number
  feeThb: number
  status: Exclude<PayoutStatus, 'cancelled'>
  dueDate: string | null
  paidOn: string | null
  method: string
  reference: string
  files: PayoutFile[]
  note: string
  pp36: Pp36
  pp36FiledOn: string | null
}
export interface Payout extends Omit<PayoutInput, 'status'> {
  id: string
  tripName: string
  totalThb: number
  status: PayoutStatus
  cancelReason: string | null
}
export interface PayoutTrip { id: string; name: string; country_code: string | null; currency: string; fx_rate: number }
