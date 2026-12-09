'use client'

// Trial booking form in admin test mode — loaded in the FormTestFrame iframe from /trial/test.
// Same TrialBookingForm (context liff) as the parent page /liff/trial; `submit` goes to the guarded
// admin test route (is_test booking: no FB conversion, no staff push/bell).

import { RoleGate } from '@/components/auth/role-gate'
import { formTestCall } from '@/lib/form-test-client'
import { TrialBookingForm } from '@/components/shared/trial-booking-form'

const submit = (booking: any) => formTestCall<{ bookingId: string }>('/api/admin/trial/test', { booking })

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <div className="p-4">
        <TrialBookingForm context="liff" submit={submit} />
      </div>
    </RoleGate>
  )
}
