import { CountUp } from '@kwamkid/ui/motion'
import { money, type BillTotals } from '@/lib/billing/totals'
import { VAT_RATE } from '@/lib/billing/labels'
import type { PriceMode } from '@/lib/billing/types'

/** Subtotal → discount → VAT → total (→ tax withheld). Form and bill page show the same list. */
export function BillTotalsList({ totals: t, priceMode, whtRate, error }: { totals: BillTotals; priceMode: PriceMode; whtRate: number; error?: string }) {
  const rows: [string, number][] = [
    ['รวมรายการ', t.subtotal],
    ...(t.discount > 0 ? [['ส่วนลด', -t.discount] as [string, number]] : []),
    ...(priceMode !== 'none' ? [['ก่อน VAT', t.net], [`VAT ${VAT_RATE}%`, t.vat]] as [string, number][] : []),
  ]
  return (
    <div className="bill-totals">
      {rows.map(([label, n]) => <div key={label}><span>{label}</span><span className="num">{money(n)}</span></div>)}
      <div className="bill-totals-sum"><span>ยอดรวมทั้งสิ้น</span><span className="num"><CountUp value={money(t.total)} /></span></div>
      {whtRate > 0 && (
        <>
          <div><span>หัก ณ ที่จ่าย {whtRate}%</span><span className="num">{money(-t.wht)}</span></div>
          <div><span>เงินที่จะได้รับ</span><span className="num">{money(t.receivable)}</span></div>
        </>
      )}
      {error && <p className="text-red-600">{error}</p>}
    </div>
  )
}
