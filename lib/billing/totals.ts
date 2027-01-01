// lib/billing/totals.ts — the only place bill money is worked out (form preview and server save).

import type { BillItem, PriceMode } from './types'
import { VAT_RATE } from './labels'

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export const lineTotal = (i: Pick<BillItem, 'qty' | 'unitPrice'>) => round2((Number(i.qty) || 0) * (Number(i.unitPrice) || 0))

export interface BillTotals { subtotal: number; discount: number; net: number; vat: number; total: number; wht: number; receivable: number }

export function billTotals(b: { items: BillItem[]; priceMode: PriceMode; discountAmount: number; whtRate: number }): BillTotals {
  const subtotal = round2(b.items.reduce((s, i) => s + lineTotal(i), 0))
  const discount = Math.min(round2(Number(b.discountAmount) || 0), subtotal)
  const after = round2(subtotal - discount)
  const vat = b.priceMode === 'exclusive' ? round2((after * VAT_RATE) / 100)
    : b.priceMode === 'inclusive' ? round2((after * VAT_RATE) / (100 + VAT_RATE)) : 0
  const total = b.priceMode === 'exclusive' ? round2(after + vat) : after
  const net = round2(total - vat)
  const wht = round2((net * (Number(b.whtRate) || 0)) / 100)
  return { subtotal, discount, net, vat, total, wht, receivable: round2(total - wht) }
}

/** tax withheld on a part payment: same share of "before VAT" as the payment has of the whole bill */
export function whtOnPayment(amount: number, bill: { totalAmount: number; netAmount: number; whtRate: number }): number {
  if (!bill.whtRate || !bill.totalAmount) return 0
  return round2((amount * (bill.netAmount / bill.totalAmount) * bill.whtRate) / 100)
}

export const money = (n: number) => (Number(n) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
