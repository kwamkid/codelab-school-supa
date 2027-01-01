'use client'

// components/liff/makeup/makeup-view.tsx — ลาและเรียนชดเชย: รอนัด · นัดแล้ว · เรียนชดเชยแล้ว ของลูกคนที่เลือก
// (every course together, so nothing hides behind a course picker) + leave quota per course.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Pill } from '@/components/ui/pill'
import { Skeleton } from '@/components/ui/skeleton'
import { StudentChips } from '@/components/ui/student-badge'
import { LiffPageHeader } from '@/components/liff/page-header'
import { DateBlock, LiffSection } from '@/components/liff/parts'
import { RequestDaySheet, type MakeupRequest } from '@/components/liff/makeup/request-day-sheet'
import type { LiffCall } from '@/components/liff/schedule/schedule-view'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { bangkokToday, thaiWeekdayDateLabel } from '@/lib/format'
import { said, tr } from '@/lib/i18n/parent'
import { toast } from 'sonner'

interface ClassMakeupData {
  classId: string
  subjectName: string
  makeups: any[]
  stats: { totalUsed: number; quotaLimit?: number | null }
}
interface StudentMakeupData { classes: Record<string, ClassMakeupData> }
interface MakeupData { students: any[]; makeupData: Record<string, StudentMakeupData> }

const ymd = (v: any) => String(v || '').slice(0, 10)
const hm = (v: any) => String(v || '').slice(0, 5)
/** stored reason 'ป่วย (ลาผ่านระบบ LIFF)' → 'ป่วย' */
const reasonText = (r: any) => String(r || '').replace(/\s*\(?ลาผ่านระบบ LIFF\)?\s*/g, '').trim()

/**
 * Leave + makeup list of the family — shared by the LIFF page (app/liff/(portal)/makeup) and
 * the admin test page (app/form-test/leave). `userKey` = who is viewing (null = not ready); `call` → routes
 * makeup | cancel-leave. `onBack` replaces the default back-to-/liff.
 */
export function MakeupView({ call, userKey, onBack }: { call: LiffCall; userKey: string | null; onBack?: () => void }) {
  const router = useRouter()
  const confirm = useConfirm()
  const back = () => (onBack ? onBack() : router.push('/liff'))
  const [data, setData] = useState<MakeupData | null>(null)
  const [failed, setFailed] = useState(false)
  const [studentId, setStudentId] = useState('')
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [asking, setAsking] = useState<MakeupRequest | null>(null)

  const load = useCallback(async () => {
    if (!userKey) return
    try {
      const res = await call('makeup', {})
      setData({ students: res.students || [], makeupData: res.makeupData || {} })
      setFailed(false)
    } catch (error) {
      console.error('Error loading data:', error)
      setFailed(true)
      toast.error(tr('ไม่สามารถโหลดข้อมูลได้'))
    }
  }, [call, userKey])
  useEffect(() => { load() }, [load])
  usePageRefresh(load)

  const students = data?.students ?? []
  // the kid who has something waiting opens first
  const defaultId = useMemo(() => {
    const has = (id: string, status?: string) => Object.values(data?.makeupData[id]?.classes ?? {})
      .some((c) => c.makeups.some((m) => (status ? m.status === status : m.status !== 'cancelled')))
    const list = data?.students ?? []
    return (list.find((s) => has(s.id, 'pending')) ?? list.find((s) => has(s.id)) ?? list[0])?.id ?? ''
  }, [data])
  const activeId = studentId || defaultId
  const student = students.find((s) => s.id === activeId)
  const classes = Object.values(data?.makeupData[activeId]?.classes ?? {})
  const items = classes.flatMap((c) => c.makeups.map((m) => ({ ...m, subject: c.subjectName })))
  const of = (status: string) => items.filter((m) => m.status === status)
  const pending = of('pending')
  const scheduled = of('scheduled').sort((a, b) => ymd(a.makeupSchedule?.date).localeCompare(ymd(b.makeupSchedule?.date)))
  const completed = of('completed').sort((a, b) => ymd(b.makeupSchedule?.date).localeCompare(ymd(a.makeupSchedule?.date)))
  const today = bangkokToday()

  // ลาที่ครอบครัวแจ้งเองผ่าน portal เท่านั้นที่ยกเลิกเองได้ (ของแอดมิน/ระบบ ต้องให้แอดมินจัดการ)
  const canCancel = (m: any) => m.status === 'pending' && ymd(m.originalSessionDate) > today
    && (m.requestedVia === 'liff' || m.reason?.includes('ลาผ่านระบบ LIFF'))

  const cancelLeave = async (m: any) => {
    const ok = await confirm({
      title: tr('ยกเลิกการลา'),
      description: tr('{0} {1} น้องจะกลับมาเรียนตามปกติในคาบนี้', m.subject, thaiWeekdayDateLabel(ymd(m.originalSessionDate))),
      confirmText: tr('ยกเลิกการลา'),
      cancelText: tr('ปิด'),
    })
    if (!ok) return
    setCancellingId(m.id)
    try {
      await call('cancel-leave', { makeupId: m.id, studentId: m.studentId, classId: m.originalClassId, scheduleId: m.originalScheduleId })
      toast.success(tr('ยกเลิกการลาแล้ว'))
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? said(error.message) : tr('ไม่สามารถยกเลิกการลาได้'))
    } finally {
      setCancellingId(null)
    }
  }

  const leaveLine = (m: any) => tr('แทนคาบ {0}{1}', thaiWeekdayDateLabel(ymd(m.originalSessionDate)), m.originalSessionNumber ? tr(' · ครั้งที่ {0}', m.originalSessionNumber) : '')
  const bookedRow = (m: any) => {
    const s = m.makeupSchedule
    const teacher = m.makeupTeacher?.nickname || m.makeupTeacher?.name
    return (
      <div key={m.id} className="soft-row items-start">
        {s?.date && <DateBlock date={ymd(s.date)} top="month" tone={m.status === 'completed' ? 'slate' : 'violet'} />}
        <div className="ml-1 min-w-0 flex-1">
          <p className="font-semibold">{m.subject}</p>
          {s?.date && <p>{tr('{0} {1}-{2} น.', thaiWeekdayDateLabel(ymd(s.date)), hm(s.startTime), hm(s.endTime))}</p>}
          <p className="text-muted-foreground">{[m.makeupBranchName, m.makeupRoomName, teacher && tr('ครู{0}', String(teacher).replace(/^ครู/, ''))].filter(Boolean).join(' · ')}</p>
          <p className="text-muted-foreground">{leaveLine(m)}</p>
        </div>
        {m.attendance?.status === 'absent' && <Pill tone="red">{tr('ไม่ได้มา')}</Pill>}
      </div>
    )
  }

  return (
    <>
      <LiffPageHeader title={tr('ลาและเรียนชดเชย')} onBack={back} />
      <div className="liff-body">
        {!data ? (
          failed
            ? <p className="soft-card soft-card-note">{tr('โหลดข้อมูลไม่สำเร็จ ลองดึงหน้าลงเพื่อโหลดใหม่')}</p>
            : <div className="soft-card space-y-3 py-4"><Skeleton className="h-6 w-40" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>
        ) : (
          <>
            {students.length > 1 && (
              <StudentChips options={students.map((s: any) => ({ id: s.id, name: s.nickname || s.name }))} value={activeId} onChange={setStudentId} />
            )}

            {items.filter((m) => m.status !== 'cancelled').length === 0 && <p className="soft-card soft-card-note">{tr('ยังไม่มีการลาหรือเรียนชดเชย')}</p>}

            {pending.length > 0 && (
              <LiffSection title={tr('รอนัดวัน {0} ครั้ง', pending.length)}>
                {pending.map((m) => (
                  <div key={m.id} className="soft-card space-y-3 py-3.5">
                    <div className="flex items-start gap-2">
                      <DateBlock date={ymd(m.originalSessionDate)} top="month" tone="yellow" />
                      <div className="ml-1 min-w-0 flex-1">
                        <p className="font-semibold">{m.subject}</p>
                        <p className="text-muted-foreground">{leaveLine(m)}</p>
                        {(reasonText(m.reason) || m.requestedByName) && (
                          <p className="text-muted-foreground">{[said(reasonText(m.reason)), m.requestedByName && tr('แจ้งโดย {0}', m.requestedByName)].filter(Boolean).join(' · ')}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button className="flex-1" onClick={() => setAsking({ kid: student?.nickname || student?.name || '', subject: m.subject, leaveDate: ymd(m.originalSessionDate) })}>{tr('ขอนัดวันชดเชย')}</Button>
                      {canCancel(m) && <Button variant="secondary" disabled={cancellingId === m.id} onClick={() => cancelLeave(m)}>{cancellingId === m.id ? tr('กำลังยกเลิก…') : tr('ยกเลิกการลา')}</Button>}
                    </div>
                  </div>
                ))}
              </LiffSection>
            )}
            {scheduled.length > 0 && <LiffSection title={tr('นัดแล้ว')}><div className="soft-card">{scheduled.map(bookedRow)}</div></LiffSection>}
            {completed.length > 0 && <LiffSection title={tr('เรียนชดเชยแล้ว')}><div className="soft-card">{completed.map(bookedRow)}</div></LiffSection>}

            {classes.length > 0 && (
              <LiffSection title={tr('สิทธิ์ลาแล้วเรียนชดเชย')}>
                <div className="soft-card">
                  {classes.map((c) => (
                    <div key={c.classId} className="soft-row">
                      <span className="min-w-0 flex-1">{c.subjectName}</span>
                      <span className="shrink-0 font-semibold">{c.stats.quotaLimit == null ? tr('ใช้ไป {0} ครั้ง', c.stats.totalUsed) : tr('ใช้ไป {0} จาก {1} ครั้ง', c.stats.totalUsed, c.stats.quotaLimit)}</span>
                    </div>
                  ))}
                </div>
              </LiffSection>
            )}
          </>
        )}
      </div>
      <RequestDaySheet item={asking} onClose={() => setAsking(null)} />
    </>
  )
}
