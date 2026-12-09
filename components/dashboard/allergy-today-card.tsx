'use client'

// "⚠ วันนี้มีเด็กที่แพ้มาเรียน" (owner 9 Dec 2026) — safety alert, always open, hidden when 0.
// Dashboard: branch from context. /teacher: pass teacherId → only that teacher's sessions
// (+ date = the day the teacher is looking at). Data: /api/admin/students/allergy-today
// → RPC get_allergy_students_on (same "real allergy" rule as lib/allergy.ts).

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { StudentInfo } from '@/components/ui/person-info'
import { Pill } from '@/components/ui/pill'
import { useBranch } from '@/contexts/BranchContext'
import { authFetch } from '@/lib/auth-fetch'
import { bangkokToday, thaiDateLabel } from '@/lib/format'

interface AllergyRow {
  studentId: string
  name: string
  nickname: string | null
  allergy: string
  specialNeeds: string | null
  kind: 'class' | 'makeup'
  subjectName: string | null
  startTime: string | null
  endTime: string | null
}

export default function AllergyTodayCard({ teacherId, date }: { teacherId?: string; date?: string }) {
  const { selectedBranchId } = useBranch()
  const [rows, setRows] = useState<AllergyRow[]>([])
  const day = date || bangkokToday()
  const isToday = day === bangkokToday()

  useEffect(() => {
    let alive = true
    const q = new URLSearchParams({ date: day })
    if (teacherId) q.set('teacherId', teacherId)
    else if (selectedBranchId) q.set('branchId', selectedBranchId)
    authFetch(`/api/admin/students/allergy-today?${q}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (alive) setRows(j?.rows || []) })
      .catch((e) => console.error('[allergy-today] load error:', e))
    return () => { alive = false }
  }, [day, teacherId, selectedBranchId])

  const kids = new Set(rows.map((r) => r.studentId)).size
  if (kids === 0) return null

  return (
    <div role="alert" className="rounded-xl border-2 border-red-300 bg-red-50 p-4">
      <div className="flex flex-wrap items-center gap-2 font-semibold text-red-800">
        <span className="rounded-lg bg-red-600 p-1.5 text-white"><AlertTriangle className="h-5 w-5" /></span>
        <span className="text-lg">{isToday ? 'วันนี้' : thaiDateLabel(day)} มีเด็กที่แพ้มาเรียน {kids} คน</span>
        <span className="font-normal text-red-700">— ระวังขนม อาหาร และของที่ให้เด็ก</span>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r, i) => (
          <div key={`${r.studentId}-${i}`} className="min-w-0 rounded-lg bg-white px-3 py-2.5 shadow-sm">
            <StudentInfo student={{ name: r.name, nickname: r.nickname }} show={['nickname']} />
            <div className="mt-1.5 flex items-start gap-1.5 font-semibold text-red-700">
              <AlertTriangle className="mt-1 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">แพ้: {r.allergy}</span>
            </div>
            {r.specialNeeds && <div className="mt-1 text-amber-700">ความต้องการพิเศษ: {r.specialNeeds}</div>}
            <div className="mt-1 flex min-w-0 items-center gap-2 text-sm text-gray-600">
              <span className="num shrink-0">{r.startTime}{r.endTime ? `–${r.endTime}` : ''}</span>
              <span className="truncate">{r.subjectName}</span>
              {r.kind === 'makeup' && <Pill tone="blue" size="xs">ชดเชย</Pill>}
            </div>
          </div>
        ))}
      </div>
      {!teacherId && (
        <Link href="/students/allergies" className="mt-3 inline-block text-sm text-red-700 hover:underline">
          ดูนักเรียนที่มีประวัติแพ้ทั้งหมด →
        </Link>
      )}
    </div>
  )
}
