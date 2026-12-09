'use client'

// การลา และชดเชย → ทดลองกรอกฟอร์มแจ้งลา (owner 2026-12-10): the parent schedule + leave pages in a phone
// frame as the sample family, "enrolled" (virtually) in real running classes. Leaves are is_test rows:
// never scheduled, no LINE, no attendance — they show on /makeup under "ข้อมูลทดสอบ".
// Pattern lib/server/form-test.ts + FormTestFrame.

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
          title="ทดลองกรอกฟอร์มแจ้งลา"
          description={`ครอบครัวตัวอย่าง (${FORM_TEST_FAMILY.parentName}) ลูก ${FORM_TEST_FAMILY.kids.map((k) => k.nickname).join(' + ')} เรียนอยู่ในคลาสจริงที่กำลังเปิด`}
          icon={FlaskConical}
          iconColor="text-amber-500"
          backHref="/makeup"
        />
        <FormTestFrame
          src="/form-test/leave"
          onClear={() => formTestClear('/api/admin/makeup/test')}
          note="ดูผลที่ การลา และชดเชย → ข้อมูลทดสอบ"
        />
      </div>
    </RoleGate>
  )
}
