'use client'

// Trip form in admin test mode — loaded in the FormTestFrame iframe from /vexteam/trips/[id]/test.
// Same TripForm as the parent LIFF page; `call` goes to the guarded admin test route (sample family, is_test rows).

import { Suspense, useCallback } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { RoleGate } from '@/components/auth/role-gate'
import { formTestCall } from '@/lib/form-test-client'
import { TripForm, type TripData } from '@/components/vex/trips/trip-form'

function TripTestForm() {
  const { id } = useParams<{ id: string }>()
  // ?reg=<registration id> = staff editing that family's real answer (admin edit page), else test mode
  const reg = useSearchParams().get('reg')
  const url = reg ? `/api/admin/vex/trips/${id}/registrations/${reg}` : `/api/admin/vex/trips/${id}/test`
  const call = useCallback((body: any) => formTestCall<TripData>(url, body), [url])
  return <TripForm call={call} />
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <Suspense>
        <TripTestForm />
      </Suspense>
    </RoleGate>
  )
}
