'use client'

import { RoleGate } from '@/components/auth/role-gate'
import { TripPayouts } from '@/components/billing/trip-payouts'
import { PageHeader } from '@/components/ui/page-header'
import { usePageRefresh } from '@/hooks/usePageRefresh'

function Payouts() {
  usePageRefresh()
  return (
    <div className="space-y-4">
      <PageHeader title="โอนเงินต่างประเทศ" description="เงินที่โอนให้ผู้จัด โรงแรม และผู้ให้บริการของทริปแข่งทุกทริป" className="mb-0" />
      <TripPayouts />
    </div>
  )
}

export default function Page() {
  return <RoleGate roles={['super_admin', 'branch_admin']}><Payouts /></RoleGate>
}
