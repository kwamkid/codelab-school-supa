'use client'

import { RoleGate } from '@/components/auth/role-gate'
import { PlanList } from '@/components/marketing/plan-list'

export default function PlansIndex() {
  return (
    <RoleGate roles={['super_admin']}>
      <PlanList />
    </RoleGate>
  )
}
