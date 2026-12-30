// components/trial/trial-progress.tsx — how far a booking has come (phone detail page): จอง → … → สมัคร.
// Cancelled bookings have no place on the line: the status badge says it.

import { Check } from 'lucide-react'
import type { TrialBooking } from '@/types/models'

const STEPS = ['จอง', 'ติดต่อ', 'นัด', 'เรียน', 'สมัคร']
const REACHED: Record<TrialBooking['status'], number> = {
  new: 0, contacted: 1, scheduled: 2, completed: 3, converted: 4, cancelled: -1,
}

export function TrialProgress({ status }: { status: TrialBooking['status'] }) {
  const reached = REACHED[status]
  if (reached < 0) return null
  return (
    <ol className="soft-card trial-steps lg:hidden">
      {STEPS.map((label, i) => (
        <li key={label} className="trial-step" data-state={i <= reached ? 'done' : i === reached + 1 ? 'next' : 'todo'}>
          <span className="trial-step-dot">{i <= reached && <Check aria-label="ผ่านแล้ว" />}</span>
          {label}
        </li>
      ))}
    </ol>
  )
}
