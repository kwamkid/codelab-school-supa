// Prefix of a paper number (PREFIX-YYMM-0001), one per kind of paper and company.
// The numbers themselves are made in SQL (next_document_number), from these columns.

export const COMPANY_PREFIXES = [
  { key: 'quotationPrefix', label: 'ใบเสนอราคา' },
  { key: 'billPrefix', label: 'ใบแจ้งหนี้' },
  { key: 'invoicePrefix', label: 'ใบเสร็จรับเงิน' },
  { key: 'taxInvoicePrefix', label: 'ใบกำกับภาษี' },
  { key: 'creditNotePrefix', label: 'ใบลดหนี้' },
  { key: 'refundNotePrefix', label: 'ใบคืนเงิน' },
] as const

export type CompanyPrefixKey = (typeof COMPANY_PREFIXES)[number]['key']
export type CompanyPrefixes = Record<CompanyPrefixKey, string>

/** Two kinds with the same prefix would print the same number on two different papers. */
export function prefixErrors(values: CompanyPrefixes): Partial<CompanyPrefixes> {
  const errors: Partial<CompanyPrefixes> = {}
  for (const { key } of COMPANY_PREFIXES) {
    const value = values[key].trim()
    if (!value) { errors[key] = 'ต้องมีตัวย่อ'; continue }
    if (!/^[A-Z0-9]+$/.test(value)) { errors[key] = 'ใช้ได้เฉพาะ A-Z และ 0-9'; continue }
    const twin = COMPANY_PREFIXES.find((p) => p.key !== key && values[p.key].trim() === value)
    if (twin) errors[key] = `ซ้ำกับ${twin.label}`
  }
  return errors
}
