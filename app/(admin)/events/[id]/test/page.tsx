'use client'

// Events → ทดลองกรอกฟอร์ม (owner 2026-12-10): the parent registration form in a phone frame, saved as
// test rows (is_test, "ทดสอบ" Pill in the registration list, never counted) — pattern lib/server/form-test.ts.
// The form itself runs in an iframe page: app/form-test/event/[id].

import { useParams } from 'next/navigation'
import { FlaskConical } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { FormTestFrame } from '@/components/ui/form-test-frame'
import { RoleGate } from '@/components/auth/role-gate'
import { formTestClear } from '@/lib/form-test-client'
import { FORM_TEST_FAMILY } from '@/lib/form-test-sample'

function EventTest() {
  const { id } = useParams<{ id: string }>()
  return (
    <div className="p-4 sm:p-6">
      <PageHeader
        title="ทดลองกรอกฟอร์ม"
        description={`ฟอร์มลงทะเบียนกิจกรรม เติมครอบครัวตัวอย่าง (${FORM_TEST_FAMILY.parentName}) ไว้ให้แล้ว แก้ได้ตามต้องการ`}
        icon={FlaskConical}
        iconColor="text-amber-500"
        backHref={`/events/${id}`}
      />
      <FormTestFrame
        src={`/form-test/event/${id}`}
        onClear={() => formTestClear(`/api/admin/events/${id}/test`)}
        note="ไม่กินที่นั่ง ไม่ส่ง LINE"
      />
    </div>
  )
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <EventTest />
    </RoleGate>
  )
}
