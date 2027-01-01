'use client'

// "แจ้งลา": reason → confirm → sent, with the way to ask for a makeup day.
// The quota line is read beside it and never blocks the request (the server has the last word).

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LiffOptions, ManBand } from '@/components/liff/parts'
import type { ScheduleEvent } from '@/components/liff/schedule-calendar'
import type { LiffCall } from '@/components/liff/schedule/schedule-view'
import { eventYmd, kidOf, timeRange } from '@/components/liff/schedule/event-view'
import { kidName } from '@/lib/line/kid-name'
import { thaiWeekdayDateLabel } from '@/lib/format'
import { said, tr } from '@/lib/i18n/parent'
import { toast } from 'sonner'

// `value` is what is stored and staff read: always Thai
const REASONS = [
  { value: 'ป่วย', label: tr('ป่วย') },
  { value: 'ติดธุระ', label: tr('ติดธุระ') },
  { value: 'เดินทาง', label: tr('เดินทาง') },
] as const
type Reason = (typeof REASONS)[number]['value']

interface Props { call: LiffCall; onDone: () => unknown; onMakeup: () => void }

export function LeaveSheet({ event, onClose, ...rest }: Props & { event: ScheduleEvent | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open={!!event} onOpenChange={(o) => { if (!o && !busy) onClose() }}>
      <DialogContent className="sm:max-w-md">
        {event && <LeaveBody key={event.id} event={event} busy={busy} setBusy={setBusy} onClose={onClose} {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

function LeaveBody({ event, call, busy, setBusy, onClose, onDone, onMakeup }: Props & {
  event: ScheduleEvent; busy: boolean; setBusy: (v: boolean) => void; onClose: () => void
}) {
  const p = event.extendedProps
  const [reason, setReason] = useState<Reason>('ป่วย')
  const [sent, setSent] = useState(false)
  const [quota, setQuota] = useState<{ used: number; limit: number | null } | null>(null)
  const sending = useRef(false)

  useEffect(() => {
    let active = true
    call('makeup', {})
      .then((res) => {
        const stats = res?.makeupData?.[p.studentId]?.classes?.[p.classId || event.classId]?.stats
        if (active && stats) setQuota({ used: stats.totalUsed, limit: stats.quotaLimit ?? null })
      })
      .catch(() => {})
    return () => { active = false }
  }, [call, p.studentId, p.classId, event.classId])

  const submit = async () => {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    try {
      await call('leave-request', {
        studentId: p.studentId,
        classId: p.classId || event.classId,
        scheduleId: p.scheduleId,
        // "ลาผ่านระบบ LIFF" marks a leave the family may cancel itself
        reason: `${reason} (ลาผ่านระบบ LIFF)`,
        type: 'scheduled',
      })
      setSent(true)
      onDone()
    } catch (error) {
      toast.error(error instanceof Error ? said(error.message) : tr('ไม่สามารถบันทึกการลาได้'))
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  const full = quota?.limit != null && quota.used >= quota.limit
  const lesson = `${thaiWeekdayDateLabel(eventYmd(event))} ${timeRange(event)}`
  return (
    <>
      <DialogHeader>
        <DialogTitle>{sent ? tr('แจ้งลาแล้ว') : tr('แจ้งลา')}</DialogTitle>
        <DialogDescription className="sr-only">{p.subjectName} {lesson}</DialogDescription>
      </DialogHeader>
      {sent ? (
        <div className="space-y-4 text-base">
          <ManBand pose="thumbsup" small={`${kidName(kidOf(event))} · ${p.subjectName}`} big={tr('แจ้งลาเรียบร้อย')}><p>{lesson}</p></ManBand>
          <Button size="lg" className="w-full" onClick={onMakeup}>{tr('นัดวันเรียนชดเชย')}</Button>
          <Button size="lg" variant="secondary" className="w-full" onClick={onClose}>{tr('ปิด')}</Button>
        </div>
      ) : (
        <div className="space-y-4 text-base">
          <div>
            <p className="text-lg font-bold">{p.subjectName} · {kidName(kidOf(event))}</p>
            <p className="text-muted-foreground">{lesson}{p.sessionNumber ? tr(' · ครั้งที่ {0}', p.sessionNumber) : ''}</p>
          </div>
          <LiffOptions<Reason> label={tr('เหตุผล')} options={[...REASONS]} value={reason} onChange={setReason} disabled={busy} />
          {quota && (
            <p className="text-muted-foreground">
              {full ? tr('ใช้สิทธิ์ลาแล้วเรียนชดเชยครบ {0} ครั้งแล้ว ติดต่อแอดมินทาง LINE', quota.limit)
                : quota.limit == null ? tr('ลาแล้วเรียนชดเชยได้')
                : tr('ลาแล้วเรียนชดเชยได้ ใช้สิทธิ์ไป {0} จาก {1} ครั้ง', quota.used, quota.limit)}
            </p>
          )}
          <Button size="lg" className="w-full" disabled={busy || full} onClick={submit}>{busy ? tr('กำลังบันทึก…') : tr('ยืนยันลา')}</Button>
        </div>
      )}
    </>
  )
}
