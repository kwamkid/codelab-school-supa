'use client'

// ผู้ปกครอง → ทดลองกรอกฟอร์มลงทะเบียน (owner 2026-12-10): the LIFF signup form in a phone frame, saved as
// an is_test family (no LINE id, out of lists/counts) — shows on /parents under "ข้อมูลทดสอบ".
// Pattern lib/server/form-test.ts + FormTestFrame.

import { FlaskConical } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { FormTestFrame } from '@/components/ui/form-test-frame'
import { RoleGate } from '@/components/auth/role-gate'
import { formTestClear } from '@/lib/form-test-client'

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <div className="p-4 sm:p-6">
        <PageHeader
          title="ทดลองกรอกฟอร์มลงทะเบียน"
          description="ฟอร์มสมัครของผู้ปกครองใน LINE — กรอกตัวอย่างไว้ให้แล้ว แก้ได้ตามต้องการ"
          icon={FlaskConical}
          iconColor="text-amber-500"
          backHref="/parents"
        />
        <FormTestFrame
          src="/form-test/register"
          onClear={() => formTestClear('/api/admin/parents/test')}
          note="ดูผลที่หน้าผู้ปกครอง → ข้อมูลทดสอบ"
        />
      </div>
    </RoleGate>
  )
}
