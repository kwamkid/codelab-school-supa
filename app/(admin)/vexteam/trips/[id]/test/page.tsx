'use client'

// VEX Team → ทริป → ทดลองกรอกฟอร์ม (owner 2026-12-10): the parent form as a sample family in a phone
// frame, saved as test rows (is_test) — pattern lib/server/form-test.ts + components/ui/form-test-frame.tsx.
// The form itself runs in an iframe page: app/form-test/trip/[id].

import { useParams } from 'next/navigation'
import { FlaskConical } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { FormTestFrame } from '@/components/ui/form-test-frame'
import { RoleGate } from '@/components/auth/role-gate'
import { formTestClear } from '@/lib/form-test-client'

function TripTest() {
  const { id } = useParams<{ id: string }>()
  return (
    <div className="p-4 sm:p-6">
      <PageHeader title="ทดลองกรอกฟอร์ม" description="ครอบครัวตัวอย่าง (สมศรี ใจดี) ลูก 2 คน ภูมิ + พิมพ์ อยู่ทีมแรกของซีซั่น" icon={FlaskConical} iconColor="text-amber-500" backHref={`/vexteam/trips/${id}`} />
      <FormTestFrame src={`/form-test/trip/${id}`} onClear={() => formTestClear(`/api/admin/vex/trips/${id}/test`)} />
    </div>
  )
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <TripTest />
    </RoleGate>
  )
}
