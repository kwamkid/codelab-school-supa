'use client'

// ทดลองเรียน → ทดลองกรอกฟอร์ม (owner 2026-12-10): the parent online trial form in a phone frame, saved as
// test bookings (is_test: "ข้อมูลทดสอบ" filter on /trial, never counted, no staff push) — pattern lib/server/form-test.ts.
// The form itself runs in an iframe page: app/form-test/trial.

import { FlaskConical } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { FormTestFrame } from '@/components/ui/form-test-frame'
import { RoleGate } from '@/components/auth/role-gate'
import { formTestClear } from '@/lib/form-test-client'
import { FORM_TEST_FAMILY } from '@/lib/form-test-sample'

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <div className="p-4 sm:p-6">
        <PageHeader
          title="ทดลองกรอกฟอร์ม"
          description={`ฟอร์มจองทดลองเรียนของผู้ปกครอง เติมครอบครัวตัวอย่าง (${FORM_TEST_FAMILY.parentName}) ไว้ให้แล้ว แก้ได้ตามต้องการ`}
          icon={FlaskConical}
          iconColor="text-amber-500"
          backHref="/trial"
        />
        <FormTestFrame
          src="/form-test/trial"
          onClear={() => formTestClear('/api/admin/trial/test')}
          note="ไม่แจ้งเตือนทีม ไม่ส่ง Facebook"
        />
      </div>
    </RoleGate>
  )
}
