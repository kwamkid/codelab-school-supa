'use client'

// VEX Team → ทริป → ทดลองกรอกฟอร์ม (owner 2026-12-10): the parent form as a sample family,
// saved as test rows (is_test) — pattern lib/server/form-test.ts + components/ui/form-test-frame.tsx

import { useCallback } from 'react'
import { useParams } from 'next/navigation'
import { FlaskConical } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { FormTestFrame } from '@/components/ui/form-test-frame'
import { RoleGate } from '@/components/auth/role-gate'
import { authFetch } from '@/lib/auth-fetch'
import { TripForm, type TripData } from '@/components/vex/trips/trip-form'

async function json(res: Response) {
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data?.success === false) throw new Error(data?.error || `Request failed (${res.status})`)
  return data
}

function TripTest() {
  const { id } = useParams<{ id: string }>()
  const call = useCallback(
    async (body: any): Promise<TripData> => json(await authFetch(`/api/admin/vex/trips/${id}/test`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })),
    [id],
  )
  const clear = async () => (await json(await authFetch(`/api/admin/vex/trips/${id}/test`, { method: 'DELETE' }))).removed as number

  return (
    <div className="p-4 sm:p-6">
      <PageHeader title="ทดลองกรอกฟอร์ม" description="ผู้ปกครองตัวอย่าง + นักเรียนทดสอบ 2 คน ในทีมแรกของซีซั่น" icon={FlaskConical} iconColor="text-amber-500" backHref={`/vexteam/trips/${id}`} />
      <FormTestFrame onClear={clear}>
        <TripForm call={call} />
      </FormTestFrame>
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
