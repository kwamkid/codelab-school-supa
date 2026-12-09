'use client'

// Trip form in admin test mode — loaded in the FormTestFrame iframe from /vexteam/trips/[id]/test.
// Same TripForm as the parent LIFF page; `call` goes to the guarded admin test route (sample family, is_test rows).

import { useCallback } from 'react'
import { useParams } from 'next/navigation'
import { RoleGate } from '@/components/auth/role-gate'
import { formTestCall } from '@/lib/form-test-client'
import { TripForm, type TripData } from '@/components/vex/trips/trip-form'

function TripTestForm() {
  const { id } = useParams<{ id: string }>()
  const call = useCallback((body: any) => formTestCall<TripData>(`/api/admin/vex/trips/${id}/test`, body), [id])
  return <TripForm call={call} />
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <TripTestForm />
    </RoleGate>
  )
}
