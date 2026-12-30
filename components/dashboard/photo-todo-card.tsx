'use client'

// Dashboard "วันนี้ต้องถ่ายรูป N คน" (owner 9 Dec 2026): students who still need
// a photo AND attend today (regular session or scheduled makeup). "Needs a photo"
// = no profile_image + a not-dropped enrollment in a class that hasn't finished —
// one definition in SQL get_students_needing_photo, via /api/admin/students/photo-todo
// (branch admins clamped, teachers see only their sessions). Camera button opens
// the shared photo dialog; the row disappears once a photo is saved. Hidden when 0.
// Shown as a tab of CareTabs.

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Camera } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StudentInfo } from '@/components/ui/person-info'
import { Pill } from '@/components/ui/pill'
import { StudentPhotoDialog, type PhotoDialogStudent } from '@/components/students/student-photo-picker'
import { useBranch } from '@/contexts/BranchContext'
import { useRefreshTick } from '@/hooks/usePageRefresh'
import { authFetch } from '@/lib/auth-fetch'
import { bangkokToday } from '@/lib/format'
import { useStudentPhotoChanges, type StudentPhotoChange } from '@/lib/student-photos'

interface PhotoTodoRow {
  studentId: string
  name: string
  nickname: string | null
  kind: 'class' | 'makeup'
  subjectName: string | null
  className: string | null
  startTime: string | null
  endTime: string | null
  branchId: string | null
}

/** "ต้องถ่ายรูป" list body — a tab of CareTabs. Reports its count. */
/** `date` = the day to list (YYYY-MM-DD, default today) — dashboard passes its selected date. */
export function PhotoTodoList({ date, onCount }: { date?: string; onCount?: (n: number) => void }) {
  const { selectedBranchId } = useBranch()
  const refreshTick = useRefreshTick()
  const [rows, setRows] = useState<PhotoTodoRow[]>([])
  const [total, setTotal] = useState(0)
  const [picking, setPicking] = useState<PhotoDialogStudent | null>(null)
  useEffect(() => {
    let alive = true
    const day = date || bangkokToday()
    const q = new URLSearchParams({ date: day })
    if (selectedBranchId) q.set('branchId', selectedBranchId)
    authFetch(`/api/admin/students/photo-todo?${q}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive || !j) return
        setRows(j.today || [])
        setTotal(Number(j.total) || 0)
      })
      .catch((e) => console.error('[photo-todo] load error:', e))
    return () => { alive = false }
  }, [selectedBranchId, date, refreshTick])

  const onPhoto = useCallback((c: StudentPhotoChange) => {
    if (!c.path) return
    setRows((rs) => {
      const had = rs.some((r) => r.studentId === c.studentId)
      if (had) setTotal((t) => Math.max(0, t - 1))
      return rs.filter((r) => r.studentId !== c.studentId)
    })
    setPicking(null)
  }, [])
  useStudentPhotoChanges(onPhoto)

  const kids = new Set(rows.map((r) => r.studentId)).size
  useEffect(() => { onCount?.(kids) }, [kids, onCount])

  // dialog stays mounted outside the card so it survives the last row disappearing
  const dialog = (
    <StudentPhotoDialog open={!!picking} onOpenChange={(o) => !o && setPicking(null)} student={picking} />
  )
  if (kids === 0) return dialog

  return (
    <>
    <div>
      <p className="mb-3 text-gray-600">เด็กที่มาเรียน{!date || date === bangkokToday() ? 'วันนี้' : 'วันนั้น'}แต่ยังไม่มีรูป</p>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-2">
              {rows.map((r, i) => (
                <div key={`${r.studentId}-${i}`} className="flex min-w-0 items-center gap-3">
                  <span className="num w-6 shrink-0 text-right text-base font-semibold text-amber-700">{i + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <StudentInfo student={{ name: r.name, nickname: r.nickname }} show={['nickname']} />
                    <div className="flex min-w-0 items-center gap-2 pl-10 text-sm text-gray-600">
                      <span className="num shrink-0">{r.startTime}{r.endTime ? `–${r.endTime}` : ''}</span>
                      <span className="truncate">{r.subjectName?.trim() || r.className}</span>
                      {r.kind === 'makeup' && <Pill tone="blue" size="xs">ชดเชย</Pill>}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    className="shrink-0 border-amber-300 bg-white text-amber-700 hover:bg-amber-100 hover:text-amber-800"
                    onClick={() => setPicking({ id: r.studentId, name: r.name, nickname: r.nickname, profileImage: null })}
                  >
                    <Camera className="h-4 w-4" /> ถ่ายรูป
                  </Button>
                </div>
              ))}
      </div>
      {total > 0 && (
        <Link href="/students?photo=missing" className="mt-3 inline-block text-sm text-amber-700 hover:underline">
          ยังไม่มีรูปทั้งหมด {total} คน (นักเรียนที่กำลังเรียนอยู่) →
        </Link>
      )}
    </div>
    {dialog}
    </>
  )
}
