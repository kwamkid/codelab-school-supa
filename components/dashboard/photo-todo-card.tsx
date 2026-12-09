'use client'

// Dashboard "วันนี้ต้องถ่ายรูป N คน" (owner 9 Dec 2026): students who still need
// a photo AND attend today (regular session or scheduled makeup). "Needs a photo"
// = no profile_image + a not-dropped enrollment in a class that hasn't finished —
// one definition in SQL get_students_needing_photo, via /api/admin/students/photo-todo
// (branch admins clamped, teachers see only their sessions). Camera button opens
// the shared photo dialog; the row disappears once a photo is saved. Hidden when 0.
// Collapsible pattern copied from birthday-card.

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Camera, ChevronDown } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { StudentInfo } from '@/components/ui/person-info'
import { Pill } from '@/components/ui/pill'
import { StudentPhotoDialog, type PhotoDialogStudent } from '@/components/students/student-photo-picker'
import { useBranch } from '@/contexts/BranchContext'
import { authFetch } from '@/lib/auth-fetch'
import { bangkokToday } from '@/lib/format'
import { useStudentPhotoChanges, type StudentPhotoChange } from '@/lib/student-photos'
import { cn } from '@/lib/utils'

const OPEN_KEY = 'dashboard:photo-todo-open'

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

export default function PhotoTodoCard() {
  const { selectedBranchId } = useBranch()
  const [rows, setRows] = useState<PhotoTodoRow[]>([])
  const [total, setTotal] = useState(0)
  const [open, setOpen] = useState(true)
  const [picking, setPicking] = useState<PhotoDialogStudent | null>(null)

  useEffect(() => {
    if (localStorage.getItem(OPEN_KEY) === '0') setOpen(false)
  }, [])

  const toggle = () => {
    setOpen((v) => {
      localStorage.setItem(OPEN_KEY, v ? '0' : '1')
      return !v
    })
  }

  useEffect(() => {
    let alive = true
    const q = new URLSearchParams({ date: bangkokToday() })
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
  }, [selectedBranchId])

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

  // dialog stays mounted outside the card so it survives the last row disappearing
  const dialog = (
    <StudentPhotoDialog open={!!picking} onOpenChange={(o) => !o && setPicking(null)} student={picking} />
  )
  if (kids === 0) return dialog

  return (
    <>
    <Card className="py-0 border-amber-200 bg-amber-50/50">
      <CardContent className="p-4">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="press-flat w-full text-left font-semibold text-base flex items-center gap-2"
        >
          <span className="p-1.5 rounded-lg bg-amber-500 text-white"><Camera className="h-4 w-4" /></span>
          วันนี้ต้องถ่ายรูป {kids} คน
          <span className="text-sm font-normal text-gray-500">
            {open ? '(เด็กที่มาเรียนวันนี้แต่ยังไม่มีรูป)' : ''}
          </span>
          <span className="ml-auto flex items-center gap-1 text-sm font-normal text-gray-500">
            {open ? 'ซ่อน' : 'แสดง'}
            <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
          </span>
        </button>
        {open && (
          <>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-2">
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
          </>
        )}
      </CardContent>
    </Card>
    {dialog}
    </>
  )
}
