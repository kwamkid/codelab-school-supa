'use client'

// components/liff/schedule/schedule-view.tsx — moved out of app/liff/(portal)/schedule/page.tsx (2026-12-10).

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Pill } from '@/components/ui/pill'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Skeleton } from '@/components/ui/skeleton'
import { StudentBadge, StudentChips } from '@/components/ui/student-badge'
import { TeacherBadge } from '@/components/ui/teacher-badge'
import { LineButton } from '@/components/liff/parts'
import { LiffPageHeader } from '@/components/liff/page-header'
import type { ScheduleEvent } from '@/components/liff/schedule-calendar'
import CourseList from '@/components/liff/schedule/course-list'
import { eventYmd, kidOf, leaveAction, sessionStatus, shortTimes, timeRange } from '@/components/liff/schedule/event-view'
import { LeaveSheet } from '@/components/liff/schedule/leave-sheet'
import MonthlyCalendar from '@/components/liff/schedule/monthly-calendar'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { getLiffCache, setLiffCache } from '@/lib/line/liff-cache'
import { getLiffInstance } from '@/lib/line/liff-client'
import { kidName } from '@/lib/line/kid-name'
import { openOaChat } from '@/lib/line/oa-chat'
import { thaiDateLabel, thaiFullWeekdayDateLabel, thaiWeekdayDateLabel } from '@/lib/format'
import { forStaff, said, tr } from '@/lib/i18n/parent'
import { toast } from 'sonner'

// Server events carry timezone-less local strings for start/end; revive to Date
// on the client (parents are in Thailand, so local parse = correct wall-clock).
// The cache stores the RAW strings — sessionStorage JSON round-trips would
// silently turn cached Date objects back into strings.
const reviveEvents = (list: any[]): ScheduleEvent[] =>
  (list || []).map((e: any) => ({ ...e, start: new Date(e.start), end: new Date(e.end) }))

/** LIFF route call: '<route>' under /api/liff (schedule | leave-request | cancel-leave) → its JSON; throws its error */
export type LiffCall = (route: string, body: Record<string, any>) => Promise<any>

interface ScheduleData { events: any[]; students: any[] }

/**
 * Parent schedule + leave request ("แจ้งลา") — shared by the LIFF page (app/liff/(portal)/schedule) and the
 * admin test page (app/form-test/leave, pattern lib/server/form-test.ts). `userKey` = who is viewing
 * (null = not ready yet); `call` decides where requests go.
 */
export function ScheduleView({ call, userKey, onProfile, headerAction, makeupHref = '/liff/makeup' }: {
  call: LiffCall; userKey: string | null; onProfile?: () => void; /** top right, e.g. the profile button */ headerAction?: React.ReactNode; makeupHref?: string
}) {
  const router = useRouter()
  const confirm = useConfirm()
  const cacheKey = userKey ? `schedule:${userKey}` : null
  // raw (string) payload: the cache round-trips JSON, Dates are revived below
  const [raw, setRaw] = useState<ScheduleData | null>(() => (cacheKey ? getLiffCache<ScheduleData>(cacheKey) ?? null : null))
  const [failed, setFailed] = useState(false)
  const [studentId, setStudentId] = useState('') // '' = every kid
  const [view, setView] = useState<'month' | 'list'>('month') // calendar first (owner 2026-12-26)
  const [openId, setOpenId] = useState<string | null>(null)
  const [leaving, setLeaving] = useState<ScheduleEvent | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const load = useCallback(async () => {
    if (!userKey || !cacheKey) return
    try {
      // from 3 months ago to the end of next year (courses run across the year end)
      const now = new Date()
      const data = await call('schedule', {
        start: new Date(now.getFullYear(), now.getMonth() - 3, 1).toISOString(),
        end: new Date(now.getFullYear() + 1, 11, 31).toISOString(),
      })
      const next = { events: data.events || [], students: data.students || [] }
      setRaw(next)
      setLiffCache(cacheKey, next)
      setFailed(false)
    } catch (error) {
      console.error('Error loading schedules:', error)
      setFailed(true)
      toast.error(tr('ไม่สามารถโหลดตารางเรียนได้'))
    }
  }, [call, userKey, cacheKey])

  useEffect(() => {
    if (!cacheKey) return
    const cached = getLiffCache<ScheduleData>(cacheKey)
    if (cached) setRaw(cached)
    load()
  }, [cacheKey, load])
  usePageRefresh(load)

  const events = useMemo(() => reviveEvents(raw?.events ?? []), [raw])
  const students = raw?.students ?? []
  const shown = useMemo(() => (studentId ? events.filter((e) => e.extendedProps.studentId === studentId) : events), [events, studentId])
  const open = events.find((e) => e.id === openId) ?? null

  const cancelLeave = async (event: ScheduleEvent) => {
    const p = event.extendedProps
    const ok = await confirm({
      title: tr('ยกเลิกการลา'),
      description: tr('{0} {1} จะกลับมาเรียนตามปกติ และได้สิทธิ์ลาคืน 1 ครั้ง', kidName(kidOf(event)), thaiWeekdayDateLabel(eventYmd(event))),
      confirmText: tr('ยกเลิกการลา'),
      cancelText: tr('ปิด'),
    })
    if (!ok) return
    setCancelling(true)
    try {
      await call('cancel-leave', { makeupId: p.makeupId, studentId: p.studentId, classId: p.classId, scheduleId: p.scheduleId })
      toast.success(tr('ยกเลิกการลาแล้ว'))
      setOpenId(null)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? said(error.message) : tr('ไม่สามารถยกเลิกการลาได้'))
    } finally {
      setCancelling(false)
    }
  }

  const startLeave = (event: ScheduleEvent) => { setOpenId(null); setLeaving(event) }

  return (
    <>
      <LiffPageHeader title={tr('ตารางเรียน')} action={headerAction} />
      <div className="liff-body">
        {!raw ? (
          failed
            ? <p className="soft-card soft-card-note">{tr('โหลดข้อมูลไม่สำเร็จ ลองดึงหน้าลงเพื่อโหลดใหม่')}</p>
            : <><Skeleton className="h-11 w-full rounded-xl" /><div className="soft-card py-4"><Skeleton className="h-72 w-full" /></div><div className="soft-card space-y-3 py-4"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div></>
        ) : students.length === 0 ? (
          <div className="soft-card space-y-3 py-6 text-center">
            <p>{tr('ยังไม่มีตารางเรียน')}</p>
            <Button onClick={() => (onProfile ? onProfile() : router.push('/liff/profile'))}>{tr('ดูข้อมูลครอบครัว')}</Button>
          </div>
        ) : (
          <>
            {/* เลือกลูก — ชิปสีประจำตัวเด็ก (ตัวเดียวกับหน้าทีม/ป้ายชื่อในหน้าหลัก) */}
            {students.length > 1 && (
              <StudentChips
                options={students.map((d: any) => ({ id: d.student.id, name: d.student.nickname || d.student.name }))}
                value={studentId}
                onChange={setStudentId}
                allLabel={tr('ทุกคน')}
              />
            )}
            <SegmentedControl
              className="border-0 bg-card sm:grid sm:w-full"
              ariaLabel={tr('มุมมองตารางเรียน')}
              value={view}
              onChange={(v) => setView(v as 'month' | 'list')}
              options={[{ value: 'month', label: tr('รายเดือน') }, { value: 'list', label: tr('รายคอร์ส') }]}
            />
            {view === 'month'
              ? <MonthlyCalendar events={shown} showKid={students.length > 1} onOpen={(e) => setOpenId(e.id)} onLeave={startLeave} />
              : <CourseList events={shown} onOpen={(e) => setOpenId(e.id)} onLeave={startLeave} />}
            <Button variant="secondary" size="lg" className="w-full bg-card" onClick={() => router.push(makeupHref)}>{tr('ดูการลาและเรียนชดเชย')}</Button>
          </>
        )}
      </div>

      <Dialog open={!!open} onOpenChange={(o) => { if (!o) setOpenId(null) }}>
        <DialogContent className="sm:max-w-md">
          {open && <EventDetail event={open} cancelling={cancelling} onLeave={() => startLeave(open)} onCancelLeave={() => cancelLeave(open)} />}
        </DialogContent>
      </Dialog>

      <LeaveSheet event={leaving} call={call} onClose={() => setLeaving(null)} onDone={load} onMakeup={() => router.push(makeupHref)} />
    </>
  )
}

function EventDetail({ event, cancelling, onLeave, onCancelLeave }: { event: ScheduleEvent; cancelling: boolean; onLeave: () => void; onCancelLeave: () => void }) {
  const p = event.extendedProps
  const status = sessionStatus(event)
  const action = leaveAction(event)
  const row = (label: string, value: React.ReactNode) => value && (
    <div className="flex gap-3 py-2"><dt className="w-16 shrink-0 text-muted-foreground">{label}</dt><dd className="min-w-0 flex-1">{value}</dd></div>
  )
  return (
    <>
      <DialogHeader>
        <DialogTitle>{p.subjectName || tr('คาบเรียน')}</DialogTitle>
        <DialogDescription className="sr-only">{tr('รายละเอียดคาบเรียน')}</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 text-base">
        <div className="flex flex-wrap items-center gap-2">
          <StudentBadge name={kidOf(event)} size="md" />
          {p.type === 'makeup' ? <Pill tone="violet">{tr('เรียนชดเชย')}</Pill> : p.sessionNumber ? <Pill>{tr('ครั้งที่ {0}', p.sessionNumber)}</Pill> : null}
          {status && <Pill tone={status.tone}>{status.label}</Pill>}
        </div>
        <dl>
          {row(tr('วัน'), thaiFullWeekdayDateLabel(eventYmd(event)))}
          {row(tr('เวลา'), timeRange(event))}
          {row(tr('ที่เรียน'), [p.branchName, p.roomName].filter(Boolean).join(' · '))}
          {row(tr('ครู'), p.teacherName && <TeacherBadge name={p.teacherName} imageUrl={p.teacherImage} size="md" />)}
          {p.hasMakeupRequest && row(tr('ชดเชย'), p.makeupScheduled ? `${thaiDateLabel(p.makeupDate)} ${shortTimes(p.makeupTime)}` : tr('รอนัดวัน'))}
        </dl>
        {action === 'leave' && <Button size="lg" className="w-full" onClick={onLeave}>{tr('แจ้งลา')}</Button>}
        {/* the server takes a leave up to the day before; the same day goes through the admin */}
        {action === 'today' && (
          <LineButton onClick={() => openOaChat(getLiffInstance(), forStaff(() => tr('ขอลาเรียนวันนี้ {0} {1} ของ{2}ค่ะ', p.subjectName, timeRange(event), kidName(kidOf(event)))))}>{tr('ลาวันนี้ แจ้งแอดมินทาง LINE')}</LineButton>
        )}
        {action === 'cancel' && <Button size="lg" variant="secondary" className="w-full" disabled={cancelling} onClick={onCancelLeave}>{cancelling ? tr('กำลังยกเลิก…') : tr('ยกเลิกการลา')}</Button>}
      </div>
    </>
  )
}
