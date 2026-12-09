'use client'

// Event registration form in admin test mode — loaded in the FormTestFrame iframe from /events/[id]/test.
// Same EventRegistrationForm as the parent LIFF page; `submit` goes to the guarded admin test route
// (is_test row: no seat taken, no FB conversion, no LINE message).

import { useCallback } from 'react'
import { useParams } from 'next/navigation'
import { RoleGate } from '@/components/auth/role-gate'
import { formTestCall } from '@/lib/form-test-client'
import { EventRegistrationForm } from '@/components/events/event-registration-form'

function EventTestForm() {
  const { id } = useParams<{ id: string }>()
  const submit = useCallback(
    (registration: any) => formTestCall<{ registrationId: string }>(`/api/admin/events/${id}/test`, { registration }),
    [id],
  )
  return <EventRegistrationForm eventId={id} submit={submit} />
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <EventTestForm />
    </RoleGate>
  )
}
