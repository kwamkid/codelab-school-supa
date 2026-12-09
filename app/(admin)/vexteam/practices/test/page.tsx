'use client'

// VEX Team → คำขอซ้อม → ทดลองกรอกฟอร์ม (owner 2026-12-10): the parent practice-request calendar as a
// parent of a real team, proposals saved as test rows (is_test, no LINE noti) — they show only under
// "ข้อมูลทดสอบ" on /vexteam/practices/requests. Pattern lib/server/form-test.ts + FormTestFrame.

import { useEffect, useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { FormTestFrame } from '@/components/ui/form-test-frame'
import { FormSelect } from '@/components/ui/form-select'
import { RoleGate } from '@/components/auth/role-gate'
import { formTestCall, formTestClear } from '@/lib/form-test-client'

const URL = '/api/admin/vex/practices/test'

function PracticeTest() {
  const [teams, setTeams] = useState<{ id: string; team_number: string; name: string | null }[]>([])
  const [teamId, setTeamId] = useState('')

  useEffect(() => {
    formTestCall<{ teams: any[]; team: { id: string } | null }>(URL, { action: 'data' })
      .then((d) => { setTeams(d.teams || []); setTeamId(d.team?.id || '') })
      .catch(() => {})
  }, [])

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader
        title="ทดลองกรอกฟอร์มขอซ้อม"
        description="เล่นเป็นผู้ปกครองของทีมที่เลือก — คำขอติดป้ายทดสอบ ไม่ส่ง LINE ไม่ขึ้นปฏิทินจริง"
        icon={FlaskConical}
        iconColor="text-amber-500"
        backHref="/vexteam/practices/requests"
      />
      {teams.length > 1 && (
        <FormSelect
          value={teamId}
          onValueChange={setTeamId}
          options={teams.map((t) => ({ value: t.id, label: `${t.team_number}${t.name ? ` — ${t.name}` : ''}` }))}
          placeholder="เลือกทีม"
          searchPlaceholder="ค้นหาทีม..."
          className="sm:max-w-xs"
        />
      )}
      {teamId && (
        <FormTestFrame
          key={teamId}
          src={`/form-test/practice?team=${teamId}`}
          onClear={() => formTestClear(URL)}
          note="ดูผลที่ คำขอซ้อม → แท็บ ข้อมูลทดสอบ"
        />
      )}
    </div>
  )
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <PracticeTest />
    </RoleGate>
  )
}
