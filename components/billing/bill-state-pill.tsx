import { Pill, type PillSize } from '@/components/ui/pill'
import { BILL_STATES, billState } from '@/lib/billing/labels'

export function BillStatePill({ bill, size }: { bill: Parameters<typeof billState>[0]; size?: PillSize }) {
  const s = BILL_STATES[billState(bill)]
  return <Pill tone={s.tone} size={size}>{s.label}</Pill>
}
