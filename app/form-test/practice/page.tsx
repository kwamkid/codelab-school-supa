'use client'

// Practice-request form in admin test mode — loaded in the FormTestFrame iframe from /vexteam/practices/test.
// Same PracticeCalendar as the parent team tab (/liff/team); calls go to the guarded admin test route
// (real team + kids, proposals flagged is_test, no LINE notification). ?team=<id> picks the team.

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { RoleGate } from '@/components/auth/role-gate'
import { LiffPageHeader } from '@/components/liff/page-header'
import { PageLoading } from '@/components/ui/loading'
import { PracticeCalendar, type Practice } from '@/components/vex/practice-calendar'
import { formTestCall } from '@/lib/form-test-client'

const URL = '/api/admin/vex/practices/test'

interface TestData {
  team: { id: string; team_number: string; name: string | null } | null
  kids: { id: string; nickname: string }[]
  practices: Practice[]
  parentId: string
}

function PracticeTestForm() {
  const teamId = useSearchParams().get('team')
  const [data, setData] = useState<TestData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    formTestCall<TestData>(URL, { action: 'data', teamId })
      .then(setData)
      .catch((e) => setError(e?.message || 'โหลดไม่สำเร็จ'))
  }, [teamId])

  const onSubmit = useCallback(async (body: { kid_id: string; practice_date: string; start_time?: string; end_time?: string; note?: string }) => {
    const res = await formTestCall<{ practices: Practice[] }>(URL, {
      action: 'practice.create', kidIds: [body.kid_id], dates: [body.practice_date],
      startTime: body.start_time, endTime: body.end_time, note: body.note,
    })
    return res.practices[0]
  }, [])
  const onEdit = useCallback(async (id: string, body: { start_time?: string; end_time?: string; note?: string | null; practice_date?: string }) => {
    const res = await formTestCall<{ practice: Practice }>(URL, {
      action: 'practice.update', practiceId: id, date: body.practice_date, startTime: body.start_time, endTime: body.end_time, note: body.note,
    })
    return res.practice
  }, [])
  const onDelete = useCallback(async (id: string) => {
    await formTestCall(URL, { action: 'practice.delete', practiceId: id })
  }, [])

  if (error) return <p className="p-4 text-base text-red-600">{error}</p>
  if (!data) return <PageLoading />
  return (
    <div className="pb-6">
      <LiffPageHeader title={data.team ? `ทีม ${data.team.team_number}` : 'ทีม'} />
      {data.team ? (
        <div className="p-3">
          <PracticeCalendar
            key={data.team.id}
            kids={data.kids}
            initialPractices={data.practices}
            viewerParentId={data.parentId}
            onSubmit={onSubmit}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </div>
      ) : (
        <p className="p-4 text-base text-gray-500">ยังไม่มีทีมในซีซั่นนี้</p>
      )}
    </div>
  )
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <Suspense fallback={<PageLoading />}>
        <PracticeTestForm />
      </Suspense>
    </RoleGate>
  )
}
