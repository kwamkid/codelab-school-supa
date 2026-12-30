'use client'

// Sessions already booked on a holiday: amber notice on /holidays + dialog that moves them.
// Opens by itself after a holiday is saved. Nothing moves and no LINE goes out until staff confirm.

import { useEffect, useRef, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Pill } from '@/components/ui/pill'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { buildClassMoveMessage } from '@/lib/class-move-message'
import { thaiDateLabel, thaiWeekdayDateLabel } from '@/lib/format'
import type { HolidayMoveClass } from '@/app/api/admin/holidays/session-moves/route'

const API = '/api/admin/holidays/session-moves'

export function HolidaySessionMoves({ savedCount }: { savedCount: number }) {
  const { data, reload } = useAdminJson<{ classes: HolidayMoveClass[] }>(API, 'ตรวจคาบที่ตรงวันหยุดไม่สำเร็จ')
  const [open, setOpen] = useState(false)
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const [notify, setNotify] = useState(true)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const openWhenLoaded = useRef(false)

  useEffect(() => {
    if (savedCount === 0) return
    openWhenLoaded.current = true
    reload()
  }, [savedCount, reload])

  const classes = data?.classes ?? []
  useEffect(() => {
    if (!openWhenLoaded.current || !data) return
    openWhenLoaded.current = false
    if (data.classes.length > 0) setOpen(true)
  }, [data])

  if (classes.length === 0) return null

  const movable = classes.filter((c) => !c.blocked)
  const manual = classes.filter((c) => c.blocked)
  const chosen = movable.filter((c) => !skipped.has(c.classId))
  const sample = chosen[0]

  const toggle = (id: string) =>
    setSkipped((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const submit = async () => {
    if (busy.current || chosen.length === 0) return
    busy.current = true
    setSaving(true)
    try {
      const res = await authFetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classIds: chosen.map((c) => c.classId), notify }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'เลื่อนคาบเรียนไม่สำเร็จ')
      if (notify && json.families > 0 && json.recipients === 0) {
        toast.error(`เลื่อนแล้ว ${json.moved} คลาส แต่ส่ง LINE ไม่สำเร็จ`)
      } else {
        toast.success(
          `เลื่อนแล้ว ${json.moved} คลาส` + (notify ? ` · แจ้ง LINE ${json.families} ครอบครัว` : ''),
          { duration: 6000 }
        )
      }
      setOpen(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'เลื่อนคาบเรียนไม่สำเร็จ')
    } finally {
      busy.current = false
      setSaving(false)
      reload()
    }
  }

  return (
    <>
      <Alert className="mb-6 border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
        <CalendarClock className="h-4 w-4" />
        <AlertTitle className="text-base">มี {classes.length} คลาสที่ยังมีคาบเรียนตรงกับวันหยุด</AlertTitle>
        <AlertDescription className="text-base">
          <p>ระบบจะไม่ส่งเตือนเรียนในวันหยุด แต่คาบยังไม่ถูกเลื่อน</p>
          <Button className="mt-3" onClick={() => setOpen(true)}>ดูและเลื่อนคาบเรียน</Button>
        </AlertDescription>
      </Alert>

      <Dialog open={open} onOpenChange={(v) => !saving && setOpen(v)}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>เลื่อนคาบเรียนที่ตรงกับวันหยุด</DialogTitle>
            <DialogDescription className="text-base">
              คาบที่ตรงวันหยุดจะเลื่อนไปครั้งถัดไป จำนวนครั้งเรียนครบเท่าเดิม และวันจบคอร์สช้าลง
            </DialogDescription>
          </DialogHeader>

          <div className="divide-y text-base">
            {movable.map((c) => (
              <div key={c.classId} className="flex items-start gap-3 py-3">
                <Checkbox
                  id={`move-${c.classId}`}
                  className="mt-1"
                  checked={!skipped.has(c.classId)}
                  onCheckedChange={() => toggle(c.classId)}
                  disabled={saving}
                />
                <Label htmlFor={`move-${c.classId}`} className="block min-w-0 flex-1 cursor-pointer space-y-1 text-base font-normal leading-normal">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium break-words">{c.className}</span>
                    <BranchBadge branchId={c.branchId} />
                    {c.clash && <Pill tone="red">ห้องหรือครูชนในวันใหม่</Pill>}
                  </span>
                  <span className="block text-muted-foreground">
                    หยุด {c.holidayDates.map((d) => thaiDateLabel(d, { year: false })).join(', ')} → เรียน {thaiWeekdayDateLabel(c.nextDate)} · จบ {thaiDateLabel(c.newEndDate)}
                  </span>
                </Label>
              </div>
            ))}
            {manual.map((c) => (
              <div key={c.classId} className="space-y-1 py-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium break-words">{c.className}</span>
                  <BranchBadge branchId={c.branchId} />
                  <Pill tone="amber">ต้องจัดเอง</Pill>
                </span>
                <span className="block text-muted-foreground">
                  หยุด {c.holidayDates.map((d) => thaiDateLabel(d, { year: false })).join(', ')} · {c.blocked}
                </span>
              </div>
            ))}
          </div>

          {sample && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Checkbox id="move-notify" checked={notify} onCheckedChange={(v) => setNotify(v === true)} disabled={saving} />
                <Label htmlFor="move-notify" className="cursor-pointer text-base font-normal">แจ้งผู้ปกครองทาง LINE (ครอบครัวละ 1 ข้อความ)</Label>
              </div>
              {notify && (
                <p className="whitespace-pre-wrap break-words rounded-lg bg-muted p-4 text-base">
                  {buildClassMoveMessage(sample.closures, [{
                    student: '(ชื่อเด็ก)',
                    subject: sample.subjectName,
                    date: sample.nextDate,
                    startTime: sample.startTime,
                    endTime: sample.endTime,
                    endDate: sample.newEndDate,
                  }])}
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>ไว้ทีหลัง</Button>
            <Button onClick={submit} disabled={saving || chosen.length === 0}>
              {saving ? 'กำลังเลื่อน...' : notify ? `เลื่อน ${chosen.length} คลาสและแจ้ง LINE` : `เลื่อน ${chosen.length} คลาส`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
