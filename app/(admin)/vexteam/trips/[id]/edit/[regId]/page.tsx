'use client'

// VEX Team → ทริป → แก้ข้อมูลแทนผู้ปกครอง (owner 2026-12-10): the parent's own form in the phone frame,
// saved straight onto that family's registration (works past the deadline and after approval).

import { useParams } from 'next/navigation'
import { Pencil } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { FormTestFrame } from '@/components/ui/form-test-frame'
import { RoleGate } from '@/components/auth/role-gate'

function TripAdminEditForm() {
  const { id, regId } = useParams<{ id: string; regId: string }>()
  return (
    <div className="p-4 sm:p-6">
      <PageHeader title="แก้ข้อมูลแทนผู้ปกครอง" description="ฟอร์มเดียวกับที่ผู้ปกครองเห็น · บันทึกแล้วยอดคำนวณใหม่ทันที" icon={Pencil} backHref={`/vexteam/trips/${id}`} />
      <FormTestFrame src={`/form-test/trip/${id}?reg=${regId}`} />
    </div>
  )
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <TripAdminEditForm />
    </RoleGate>
  )
}
