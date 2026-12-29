'use client'

import { useParams } from 'next/navigation'
import { RoleGate } from '@/components/auth/role-gate'
import { PlanView } from '@/components/marketing/plan-view'

export default function PlanPage() {
  const { slug } = useParams<{ slug: string }>()
  return (
    <RoleGate roles={['super_admin']}>
      <PlanView slug={slug} />
    </RoleGate>
  )
}
