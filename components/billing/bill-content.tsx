import { BillTotalsList } from '@/components/billing/bill-totals-list'
import { DetailPanel, DetailSection } from '@/components/ui/detail-panel'
import { billTotals, lineTotal, money } from '@/lib/billing/totals'
import type { BillInput } from '@/lib/billing/types'

/** Who it is for, the lines and the totals: same block for bills and quotations. */
export function BillContent({ paper, companyName }: { paper: BillInput; companyName?: string }) {
  const c = paper.customer
  return (
    <DetailPanel>
      <DetailSection title="ลูกค้า">
        <div className="text-lg font-semibold">{c.name}</div>
        <div className="space-y-1 text-gray-600 dark:text-gray-300">
          {c.address && <p>{c.address}</p>}
          {c.taxId && <p>เลขผู้เสียภาษี <span className="num">{c.taxId}</span> {c.branchLabel}</p>}
          {(c.contactName || c.phone) && <p>{[c.contactName, c.phone].filter(Boolean).join(' · ')}</p>}
        </div>
      </DetailSection>
      <DetailSection title="รายการ">
        <div className="divide-y">
          {paper.items.map((i, n) => (
            <div key={n} className="flex items-start justify-between gap-4 py-3 first:pt-0">
              <div className="min-w-0">
                <div className="font-medium">{i.description}</div>
                <div className="num text-gray-500">{i.qty.toLocaleString('th-TH')} {i.unit} × {money(i.unitPrice)}</div>
              </div>
              <span className="num shrink-0 font-medium">{money(lineTotal(i))}</span>
            </div>
          ))}
        </div>
        <BillTotalsList totals={billTotals(paper)} priceMode={paper.priceMode} whtRate={paper.whtRate} />
      </DetailSection>
      {paper.note && <DetailSection title="หมายเหตุ"><p className="whitespace-pre-line">{paper.note}</p></DetailSection>}
      {companyName && <DetailSection title="ออกในนาม"><p>{companyName}</p></DetailSection>}
    </DetailPanel>
  )
}
