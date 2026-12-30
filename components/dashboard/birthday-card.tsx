'use client'

// Birthday list (a tab of CareTabs): kids whose birthday (next 14 days) falls within
// ±2 days of one of their own class sessions — i.e. they'll be AT CodeLab
// around their birthday, so staff can prepare a wish. Data from the
// get_upcoming_birthdays RPC (one round-trip, Bangkok dates). Renders nothing
// when no birthdays match.
// Shared: admin dashboard (branch from context) and teacher home (`teacherId`
// → only kids in sessions that teacher teaches, all branches).

import { useEffect, useState } from 'react'
import { getClient } from '@/lib/supabase/client'
import { useBranch } from '@/contexts/BranchContext'
import { useRefreshTick } from '@/hooks/usePageRefresh'
import { StudentInfo } from '@/components/ui/person-info'

interface BirthdayEntry {
  studentName: string
  fullName: string
  birthday: string // yyyy-mm-dd
  turning: number
  sessions: {
    subjectName: string
    subjectColor: string | null
    sessionDate: string
    startTime: string
    endTime: string
    branchName: string | null
  }[]
}

const THAI_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

function thaiShort(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`)
  return `${THAI_DAYS[d.getDay()]} ${d.getDate()} ${THAI_MONTHS[d.getMonth()]}`
}

/** Birthday list body — shown inside CareTabs (dashboard + /teacher). Reports its count. */
export function BirthdayList({ teacherId, onCount }: { teacherId?: string; onCount?: (n: number) => void }) {
  const { selectedBranchId } = useBranch()
  const refreshTick = useRefreshTick()
  const branchId = teacherId ? null : selectedBranchId || null
  const [entries, setEntries] = useState<BirthdayEntry[]>([])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const supabase = getClient() as any
        const { data, error } = await supabase.rpc('get_upcoming_birthdays', {
          p_branch_id: branchId,
          p_days: 14,
          p_teacher_id: teacherId || null,
        })
        if (!error && active) setEntries(data || [])
      } catch (e) {
        console.error('[birthday-card] load error:', e)
      }
    })()
    return () => { active = false }
  }, [branchId, teacherId, refreshTick])

  useEffect(() => { onCount?.(entries.length) }, [entries.length, onCount])

  if (entries.length === 0) return null

  return (
    <div>
      <p className="mb-3 text-gray-600">{teacherId ? 'เด็กในคาบของฉัน ' : ''}ที่มีเรียนช่วงวันเกิด ±2 วัน (14 วันข้างหน้า)</p>
      {/* one card per child (owner 2026-12-10: without frames the rows ran together) — same look as AllergyTodayList */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-3">
          {entries.map((e, i) => (
            <div key={`${e.fullName}-${i}`} className="min-w-0 rounded-lg border border-pink-200 bg-pink-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <StudentInfo student={{ name: e.fullName || e.studentName, nickname: e.studentName }} show={['nickname']} />
                <span className="text-sm text-gray-600 shrink-0">
                  🎂 {thaiShort(e.birthday)} · ครบ <span className="font-bold text-pink-600">{e.turning}</span> ปี
                </span>
              </div>
              <div className="mt-2 space-y-1">
                {e.sessions.map((s, j) => (
                  <div key={j} className="flex items-center gap-2 text-sm text-gray-600">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.subjectColor || '#94A3B8' }} />
                    <span className="truncate">{s.subjectName}</span>
                    <span className="shrink-0 text-gray-500">
                      {thaiShort(s.sessionDate)} {s.startTime?.slice(0, 5)}
                      {s.sessionDate === e.birthday && <span className="ml-1 text-pink-600 font-medium">ตรงวันเกิด!</span>}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
      </div>
    </div>
  )
}
