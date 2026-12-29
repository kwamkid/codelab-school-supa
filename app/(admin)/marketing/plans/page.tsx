import { redirect } from 'next/navigation'
import { MARKETING_PLANS } from '@/lib/marketing/plans'

export default function PlansIndex() {
  redirect(`/marketing/plans/${MARKETING_PLANS[0].slug}`)
}
