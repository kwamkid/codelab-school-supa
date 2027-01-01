'use client'

// Practice scheduling calendar for parents (ported from codelab-team-scheduler).
// ใช้ร่วมกัน 2 ที่: /team (ลิงก์ทีมแบบ token) และแท็บ "ทีม" ในแอปผู้ปกครอง
// (/liff/team) — ฝั่งเรียกใช้เป็นคนต่อ API เอง คอมโพเนนต์นี้ไม่รู้จัก endpoint ไหนเลย
// Month grid: tap days to SELECT them (multi-select, toggle) → an action bar
// appears → "จองซ้อม" opens one form (kid + start/end time + note) that submits
// one practice request per selected day. Each proposed practice shows as a chip
// coloured by its approval status. Below the grid, a list of this month's
// proposals. Tapping a chip opens its detail.

import { useEffect, useMemo, useState } from 'react'
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameDay,
  isSameMonth,
  isBefore,
  startOfDay,
  format,
} from 'date-fns'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, X, Plus, Pencil, Trash2, CalendarPlus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { monthYearLabel, thaiDateLabel, thaiFullWeekdayDateLabel, thaiWeekdayDateLabel, weekdayShort } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { TimeRangePicker } from '@/components/ui/time-range-picker'
import { StudentBadge, StudentChips, StudentMultiChips } from '@/components/ui/student-badge'
import type { PracticeStatus } from '@/lib/vex/types'
import { Tooltip } from '@/components/ui/tooltip'
import { said, tr } from '@/lib/i18n/parent'

interface Kid { id: string; nickname: string }
export interface Practice {
  id: string
  kid_id: string
  parent_id: string | null // null/ไม่ตรง viewer = ของบ้านอื่นหรือแอดมินเพิ่ม (ดูได้ แก้ไม่ได้)
  practice_date: string // YYYY-MM-DD
  start_time: string | null
  end_time: string | null
  note: string | null
  status: PracticeStatus
  reject_reason?: string | null // เหตุผลจากแอดมินเมื่อไม่อนุมัติ
}

interface Props {
  /** always one column (parent app = phone-width frame even on a computer, where `lg:` still fires) */
  stacked?: boolean
  /** เด็กทุกคนในทีม — ใช้แสดงชื่อบนปฏิทิน/ตัวกรอง (เห็นของบ้านอื่นด้วย) */
  kids: Kid[]
  /**
   * เด็กที่ "จองซ้อมให้ได้" — ค่าเริ่มต้นคือทุกคนในทีม (พฤติกรรมเดิมของ /team)
   * ฝั่งแอปผู้ปกครองส่งเฉพาะลูกตัวเอง เพราะ server กันไม่ให้จองแทนบ้านอื่น
   */
  proposableKids?: Kid[]
  initialPractices: Practice[]
  viewerParentId: string | null
  onSubmit: (body: {
    kid_id: string
    practice_date: string
    start_time?: string
    end_time?: string
    note?: string
  }) => Promise<Practice>
  onEdit: (
    id: string,
    body: { start_time?: string; end_time?: string; note?: string | null; practice_date?: string }
  ) => Promise<Practice>
  onDelete: (id: string) => Promise<void>
  /** กด "บันทึกลงปฏิทิน" ในรายละเอียดวันซ้อมที่อนุมัติแล้ว (ไม่ส่ง = ไม่แสดงปุ่ม) */
  onAddToCalendar?: (practice: Practice, kidName: string) => void
}

const STATUS_META: Record<PracticeStatus, { label: string; chip: string; dot: string }> = {
  proposed: { label: tr('รออนุมัติ'), chip: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-400' },
  approved: { label: tr('อนุมัติแล้ว'), chip: 'bg-green-100 text-green-700 border-green-200', dot: 'bg-green-500' },
  rejected: { label: tr('ไม่อนุมัติ'), chip: 'bg-red-100 text-red-600 border-red-200', dot: 'bg-red-400' },
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0].map(weekdayShort)

function hhmm(t: string | null) {
  return t ? t.slice(0, 5) : ''
}

interface LastUsed {
  kidId: string
  start: string
  end: string
  note: string
}

export function PracticeCalendar({
  kids,
  proposableKids,
  initialPractices,
  viewerParentId,
  onSubmit,
  onEdit,
  onDelete,
  onAddToCalendar,
  stacked = false,
}: Props) {
  const formKids = proposableKids && proposableKids.length > 0 ? proposableKids : kids
  const [practices, setPractices] = useState<Practice[]>(initialPractices)
  // the page re-read the team (pull to refresh, silent revalidate after a cached view)
  useEffect(() => setPractices(initialPractices), [initialPractices])
  const [currentDate, setCurrentDate] = useState(new Date())
  const [kidFilter, setKidFilter] = useState<string>('all') // kid id
  // แท็บสถานะของรายการเดือนนี้ — ค่าเริ่มต้นเลือกให้เอง: ถ้ามีที่รออนุมัติให้เปิด
  // แท็บนั้นก่อน (เป็นสิ่งที่ต้องติดตาม) ไม่งั้นเปิดแท็บที่อนุมัติแล้ว
  const [statusTab, setStatusTab] = useState<PracticeStatus | null>(null)

  // Remember the last-entered values so proposing the next day is one tap away.
  const [lastUsed, setLastUsed] = useState<LastUsed>({
    kidId: (proposableKids || kids)[0]?.id ?? '',
    start: '09:00',
    end: '12:00',
    note: '',
  })

  // จิ้มเลือกหลายวันบนปฏิทินก่อน แล้วค่อยกด "จองซ้อม" เปิดฟอร์มครั้งเดียว
  const [selectedDates, setSelectedDates] = useState<string[]>([]) // YYYY-MM-DD[]
  const [proposeOpen, setProposeOpen] = useState(false)
  const [viewing, setViewing] = useState<Practice | null>(null)

  const kidName = (id: string) => kids.find((k) => k.id === id)?.nickname || '-'

  // Build the month grid (weeks start Monday).
  const days = useMemo(() => {
    const monthStart = startOfMonth(currentDate)
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 })
    const calEnd = endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 })
    const out: Date[] = []
    let d = calStart
    while (d <= calEnd) {
      out.push(d)
      d = addDays(d, 1)
    }
    return out
  }, [currentDate])

  const today = startOfDay(new Date())
  const totalWeeks = Math.ceil(days.length / 7)

  // Kid filter applies to both the calendar chips and the list.
  const visible = useMemo(
    () => (kidFilter === 'all' ? practices : practices.filter((p) => p.kid_id === kidFilter)),
    [practices, kidFilter]
  )

  const forDay = (date: Date) =>
    visible.filter((p) => isSameDay(new Date(p.practice_date + 'T00:00:00'), date))

  const monthPractices = useMemo(
    () =>
      visible
        .filter((p) => isSameMonth(new Date(p.practice_date + 'T00:00:00'), currentDate))
        .sort((a, b) => a.practice_date.localeCompare(b.practice_date) || (a.start_time || '').localeCompare(b.start_time || '')),
    [visible, currentDate]
  )

  const byStatus = useMemo(
    () => ({
      proposed: monthPractices.filter((p) => p.status === 'proposed'),
      approved: monthPractices.filter((p) => p.status === 'approved'),
      rejected: monthPractices.filter((p) => p.status === 'rejected'),
    }),
    [monthPractices]
  )
  // ยังไม่เคยแตะแท็บเอง → เลือกให้: มีของรออนุมัติเปิดอันนั้น ไม่งั้นอนุมัติแล้ว
  const activeStatusTab: PracticeStatus =
    statusTab ?? (byStatus.proposed.length > 0 ? 'proposed' : 'approved')
  const listPractices = byStatus[activeStatusTab]

  // จิ้มวัน = toggle เลือก/ไม่เลือก (เลือกได้หลายวัน ข้ามสัปดาห์/ข้ามเดือนก็ได้)
  const toggleDay = (date: Date) => {
    // Don't allow proposing on past days.
    if (isBefore(date, today)) return
    const key = format(date, 'yyyy-MM-dd')
    setSelectedDates((prev) =>
      prev.includes(key) ? prev.filter((d) => d !== key) : [...prev, key].sort()
    )
  }

  const handleCreated = (created: Practice[], remember: LastUsed) => {
    setPractices((prev) => [...prev, ...created])
    setLastUsed(remember)
    setProposeOpen(false)
    setSelectedDates([])
  }

  const handleUpdated = (updated: Practice) => {
    setPractices((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
    setViewing(updated)
  }

  const handleDeleted = (id: string) => {
    setPractices((prev) => prev.filter((p) => p.id !== id))
    setViewing(null)
  }

  return (
    <div className={cn('grid gap-4', !stacked && 'lg:grid-cols-[1fr_360px] lg:items-start')}>
      {/* Left column: calendar
          min-w-0: ถ้าไม่ใส่ แถบชิปชื่อเด็ก (overflow-x-auto) จะดันความกว้างของ
          grid track จนหน้าทั้งหน้าเลื่อนออกขวาบนมือถือ */}
      <div className="space-y-4 min-w-0">
      {/* Calendar nav */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setCurrentDate(subMonths(currentDate, 1))}
          className="inline-flex size-11 items-center justify-center rounded-xl bg-white text-gray-600 hover:bg-gray-50"
          aria-label={tr('เดือนก่อนหน้า')}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="font-bold text-lg">{monthYearLabel(format(currentDate, 'yyyy-MM'))}</div>
        <button
          type="button"
          onClick={() => setCurrentDate(addMonths(currentDate, 1))}
          className="inline-flex size-11 items-center justify-center rounded-xl bg-white text-gray-600 hover:bg-gray-50"
          aria-label={tr('เดือนถัดไป')}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* ตัวกรองเด็ก — ชิปสีประจำตัว (StudentChips ตัวเดียวกับหน้าตารางเรียน/หน้าทีม)
          แสดงเด็กทุกคนในทีม ผู้ปกครองจะได้เห็นว่าวันไหนมีเพื่อนคนไหนมาซ้อมด้วย */}
      {kids.length > 1 && (
        <StudentChips
          options={kids.map((k) => ({ id: k.id, name: k.nickname }))}
          value={kidFilter === 'all' ? '' : kidFilter}
          onChange={(id) => setKidFilter(id || 'all')}
          allLabel={tr('ทุกคน')}
          size="sm"
          className="pb-1"
        />
      )}

      {/* แถบสรุปวันที่จิ้มเลือก — โผล่เมื่อเลือกอย่างน้อย 1 วัน */}
      {selectedDates.length > 0 && (
        <div className="sticky top-2 z-30 flex items-center gap-2 rounded-xl border-2 border-primary/40 bg-white p-2 shadow-sm">
          <p className="flex-1 pl-1 text-sm font-medium">
            {tr('เลือกแล้ว {0} วัน', selectedDates.length)}
          </p>
          <Button size="sm" variant="ghost" onClick={() => setSelectedDates([])}>
            {tr('ล้าง')}
          </Button>
          <Button size="sm" onClick={() => setProposeOpen(true)}>
            {tr('จองซ้อม')}
          </Button>
        </div>
      )}

      {/* Month grid */}
      <div className="overflow-hidden rounded-2xl bg-white">
        <div className="grid grid-cols-7 bg-gray-50">
          {WEEKDAYS.map((w, i) => (
            <div
              key={w}
              className={cn('p-2 text-center text-xs font-semibold', i >= 5 ? 'text-primary' : 'text-gray-500')}
            >
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7" style={{ gridTemplateRows: `repeat(${totalWeeks}, minmax(64px, 1fr))` }}>
          {days.map((day, idx) => {
            const items = forDay(day)
            const inMonth = isSameMonth(day, currentDate)
            const isToday = isSameDay(day, today)
            const isPast = isBefore(day, today) && !isToday
            const isWeekend = day.getDay() === 0 || day.getDay() === 6
            const isLastRow = idx >= days.length - 7
            const isLastCol = (idx + 1) % 7 === 0
            const isSelected = selectedDates.includes(format(day, 'yyyy-MM-dd'))

            return (
              <div
                key={idx}
                onClick={() => toggleDay(day)}
                className={cn(
                  'min-h-[64px] p-1 transition-colors',
                  !isLastRow && 'border-b',
                  !isLastCol && 'border-r',
                  !inMonth && 'bg-gray-50/60',
                  isPast ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-primary/5',
                  isToday && 'bg-amber-50/60',
                  // rounded-lg กันกรอบไฮไลต์โดนมุมโค้งของกล่องปฏิทิน (overflow-hidden) เฉือน
                  isSelected && 'bg-primary/10 ring-2 ring-inset ring-primary rounded-lg'
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'text-xs font-medium w-6 h-6 flex items-center justify-center rounded-full',
                      !inMonth && 'text-gray-300',
                      inMonth && isPast && 'text-gray-400',
                      inMonth && isWeekend && !isPast && 'text-primary',
                      isToday && 'bg-primary text-white',
                      isSelected && !isToday && 'bg-primary text-white'
                    )}
                  >
                    {format(day, 'd')}
                  </span>
                  {!isPast && inMonth && items.length === 0 && (
                    <Plus className="h-3.5 w-3.5 text-gray-300" />
                  )}
                </div>
                <div className="space-y-0.5 mt-0.5">
                  {items.slice(0, 3).map((p) => (
                    <Tooltip label={`${kidName(p.kid_id)} ${hhmm(p.start_time)}`} key={p.id}><button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setViewing(p)
                      }}
                      className={cn(
                        'block w-full min-w-0 text-left text-[10px] leading-tight px-1 py-0.5 rounded border truncate',
                        STATUS_META[p.status].chip
                      )}
                    >
                      {kidName(p.kid_id)}
                    </button></Tooltip>
                  ))}
                  {items.length > 3 && (
                    <div className="text-[10px] text-gray-400 text-center">+{items.length - 3}</div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-xs text-gray-500 px-1">
        {(['proposed', 'approved', 'rejected'] as PracticeStatus[]).map((s) => (
          <span key={s} className="flex items-center gap-1">
            <span className={cn('h-2.5 w-2.5 rounded-full', STATUS_META[s].dot)} />
            {STATUS_META[s].label}
          </span>
        ))}
      </div>
      </div>{/* /left column */}

      {/* Right column: this month's list (sticks alongside the calendar on desktop) */}
      <div className={cn('min-w-0', !stacked && 'lg:sticky lg:top-4')}>
        <h3 className="font-semibold px-1 mb-2">{tr('รายการเดือนนี้ ({0})', monthPractices.length)}</h3>

        {/* แยกตามสถานะเป็นแท็บ — เดิมกองรวมกันจนหาของที่รออนุมัติไม่เจอ */}
        <Tabs value={activeStatusTab} onValueChange={(v) => setStatusTab(v as PracticeStatus)}>
          <TabsList className="grid w-full grid-cols-3">
            {(['proposed', 'approved', 'rejected'] as PracticeStatus[]).map((st) => (
              <TabsTrigger key={st} value={st} className="text-sm">
                {STATUS_META[st].label} ({byStatus[st].length})
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {listPractices.length === 0 ? (
          <p className="text-center text-gray-500 py-6 text-base">
            {monthPractices.length === 0
              ? tr('แตะวันบนปฏิทินเพื่อจองวันซ้อม')
              : tr('เดือนนี้ไม่มีรายการ{0}', STATUS_META[activeStatusTab].label)}
          </p>
        ) : (
          <div className={cn('space-y-2 mt-2', !stacked && 'lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1')}>
            {listPractices.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setViewing(p)}
                className="w-full text-left bg-white rounded-2xl p-3.5 flex items-center justify-between gap-3 hover:bg-gray-50"
              >
                <div className="min-w-0">
                  <StudentBadge name={kidName(p.kid_id)} />
                  <div className="text-sm text-gray-600 mt-1">
                    {thaiDateLabel(p.practice_date, { year: false })}
                    {p.start_time ? ` ${hhmm(p.start_time)}` : ''}
                    {p.end_time ? ` - ${hhmm(p.end_time)}` : ''}
                  </div>
                  {p.note && <div className="text-xs text-gray-500 truncate">{p.note}</div>}
                </div>
                <Badge className={STATUS_META[p.status].chip}>{STATUS_META[p.status].label}</Badge>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Propose modal */}
      {proposeOpen && selectedDates.length > 0 && (
        <ProposeModal
          kids={formKids}
          dates={selectedDates}
          defaults={lastUsed}
          onClose={() => setProposeOpen(false)}
          onSubmit={onSubmit}
          onCreated={handleCreated}
        />
      )}

      {/* Detail modal */}
      {viewing && (
        <DetailModal
          practice={viewing}
          kidName={kidName(viewing.kid_id)}
          onAddToCalendar={onAddToCalendar}
          isMine={!!viewerParentId && viewing.parent_id === viewerParentId}
          onClose={() => setViewing(null)}
          onEdit={onEdit}
          onDelete={onDelete}
          onUpdated={handleUpdated}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  )
}

// ---- Propose modal -------------------------------------------------------

function ProposeModal({
  kids,
  dates,
  defaults,
  onClose,
  onSubmit,
  onCreated,
}: {
  kids: Kid[]
  dates: string[] // YYYY-MM-DD, sorted — จิ้มเลือกจากปฏิทินมาแล้ว
  defaults: LastUsed
  onClose: () => void
  onSubmit: Props['onSubmit']
  onCreated: (created: Practice[], remember: LastUsed) => void
}) {
  // Pre-fill from the last-used values (so proposing the next day is fast).
  // เลือกได้หลายคน — จองให้ทั้งทีมทีเดียวจบ (เดิมต้องเปิดฟอร์มทีละคน)
  const [kidIds, setKidIds] = useState<string[]>(
    defaults.kidId ? [defaults.kidId] : kids[0] ? [kids[0].id] : []
  )
  const [start, setStart] = useState(defaults.start || '09:00')
  const [end, setEnd] = useState(defaults.end || '12:00')
  const [note, setNote] = useState(defaults.note || '')
  const [submitting, setSubmitting] = useState(false)

  const daysCount = dates.length

  const submit = async () => {
    if (submitting) return
    if (kidIds.length === 0) return toast.error(tr('เลือกเด็กอย่างน้อย 1 คน'))
    if (start && end && end <= start) return toast.error(tr('เวลาสิ้นสุดต้องหลังเวลาเริ่ม'))

    setSubmitting(true)
    try {
      // ส่งทีละ (คน × วัน) — หนึ่งคำขอต่อหนึ่งคนหนึ่งวัน เหมือนที่แอดมินเห็น
      const created: Practice[] = []
      for (const kid of kidIds) {
        for (const d of dates) {
          const p = await onSubmit({
            kid_id: kid,
            practice_date: d,
            start_time: start || undefined,
            end_time: end || undefined,
            note: note.trim() || undefined,
          })
          created.push(p)
        }
      }

      const kidsCount = kidIds.length
      toast.success(
        kidsCount > 1 || daysCount > 1
          ? tr('ส่งคำขอซ้อม {0} คน × {1} วัน ({2} รายการ)', kidsCount, daysCount, created.length)
          : tr('ส่งคำขอซ้อมแล้ว')
      )
      onCreated(created, { kidId: kidIds[0], start, end, note: note.trim() })
    } catch (e: any) {
      toast.error(said(e?.message) || tr('ส่งคำขอไม่สำเร็จ'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalShell
      title={tr('จองวันซ้อม')}
      subtitle={
        daysCount === 1
          ? thaiFullWeekdayDateLabel(dates[0])
          : tr('{0} วัน (เวลาเดียวกันทุกวัน)', daysCount)
      }
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>{tr('เด็ก {0}', (kidIds.length > 1 && tr('({0} คน)', kidIds.length)) || '')}</Label>
          <StudentMultiChips
            options={kids.map((k) => ({ id: k.id, name: k.nickname }))}
            values={kidIds}
            onChange={setKidIds}
          />
        </div>

        <div className="space-y-2">
          <Label>{tr('เวลา')}</Label>
          <TimeRangePicker
            startTime={start}
            endTime={end}
            onStartTimeChange={setStart}
            onEndTimeChange={setEnd}
          />
        </div>

        {/* วันที่เลือกมาจากปฏิทิน — โชว์ให้ทวนก่อนส่ง */}
        {daysCount > 1 && (
          <div className="rounded-lg border p-3 space-y-1.5">
            <p className="text-sm font-medium">{tr('วันที่เลือก ({0} วัน)', daysCount)}</p>
            <div className="flex flex-wrap gap-1.5">
              {dates.map((d) => (
                <Badge key={d} variant="outline" className="text-xs">
                  {thaiWeekdayDateLabel(d)}
                </Badge>
              ))}
            </div>
            <p className="text-xs text-gray-500">{tr('แต่ละวันเป็นคำขอแยกกัน')}</p>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="pc_note">{tr('หมายเหตุ (ไม่บังคับ)')}</Label>
          <Input id="pc_note" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        <div className="flex gap-3 pt-1">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={submitting}>
            {tr('ยกเลิก')}
          </Button>
          <Button onClick={submit} className="flex-1" disabled={submitting}>
            {submitting ? tr('กำลังส่ง...') : daysCount > 1 ? tr('ส่ง {0} วัน', daysCount) : tr('ส่งคำขอ')}
          </Button>
        </div>
      </div>
    </ModalShell>
  )
}

// ---- Detail modal --------------------------------------------------------

function DetailModal({
  practice,
  kidName,
  isMine,
  onClose,
  onEdit,
  onDelete,
  onUpdated,
  onDeleted,
  onAddToCalendar,
}: {
  practice: Practice
  kidName: string
  isMine: boolean // ของบ้านอื่น/แอดมินเพิ่ม = ดูได้อย่างเดียว (server ก็กัน ownership อีกชั้น)
  onClose: () => void
  onEdit: Props['onEdit']
  onDelete: Props['onDelete']
  onUpdated: (p: Practice) => void
  onDeleted: (id: string) => void
  onAddToCalendar?: Props['onAddToCalendar']
}) {
  const editable = practice.status === 'proposed' && isMine
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [start, setStart] = useState(hhmm(practice.start_time) || '09:00')
  const [end, setEnd] = useState(hhmm(practice.end_time) || '12:00')
  const [note, setNote] = useState(practice.note || '')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (busy) return
    if (start && end && end <= start) return toast.error(tr('เวลาสิ้นสุดต้องหลังเวลาเริ่ม'))
    setBusy(true)
    try {
      const updated = await onEdit(practice.id, {
        start_time: start || undefined,
        end_time: end || undefined,
        note: note.trim() || null,
      })
      toast.success(tr('บันทึกการแก้ไขแล้ว'))
      onUpdated(updated)
      setMode('view')
    } catch (e: any) {
      toast.error(said(e?.message) || tr('แก้ไขไม่สำเร็จ'))
    } finally {
      setBusy(false)
    }
  }

  const doDelete = async () => {
    if (busy) return
    setBusy(true)
    try {
      await onDelete(practice.id)
      toast.success(tr('ยกเลิกคำขอแล้ว'))
      onDeleted(practice.id)
    } catch (e: any) {
      toast.error(said(e?.message) || tr('ยกเลิกไม่สำเร็จ'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalShell title={tr('รายละเอียดการซ้อม')} onClose={onClose}>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-gray-500">{tr('เด็ก')}</span>
          <StudentBadge name={kidName} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-gray-500">{tr('วันที่')}</span>
          <span className="font-medium">
            {thaiDateLabel(practice.practice_date, { year: true })}
          </span>
        </div>

        {mode === 'view' ? (
          <>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">{tr('เวลา')}</span>
              <span className="font-medium">
                {hhmm(practice.start_time) || '-'}
                {practice.end_time ? ` - ${hhmm(practice.end_time)}` : ''}
              </span>
            </div>
            {practice.note && (
              <div>
                <div className="text-gray-500 mb-1">{tr('หมายเหตุ')}</div>
                <div className="bg-gray-50 rounded-lg p-2 text-sm">{practice.note}</div>
              </div>
            )}
            {practice.status === 'approved' && onAddToCalendar && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => onAddToCalendar(practice, kidName)}
              >
                <CalendarPlus className="h-4 w-4 mr-1" />
                {tr('บันทึกลงปฏิทิน')}
              </Button>
            )}
          </>
        ) : (
          <>
            <div className="space-y-1">
              <Label className="text-xs text-gray-500">{tr('เวลา')}</Label>
              <TimeRangePicker
                startTime={start}
                endTime={end}
                onStartTimeChange={setStart}
                onEndTimeChange={setEnd}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="d_note" className="text-xs text-gray-500">{tr('หมายเหตุ')}</Label>
              <Input id="d_note" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="text-gray-500">{tr('สถานะ')}</span>
          <Badge className={STATUS_META[practice.status].chip}>{STATUS_META[practice.status].label}</Badge>
        </div>

        {practice.status === 'rejected' && practice.reject_reason && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {tr('เหตุผลที่ไม่อนุมัติ: {0}', practice.reject_reason)}
          </div>
        )}

        {!editable && (
          <p className="text-xs text-gray-400">{tr('คำขอนี้ถูกตรวจแล้ว จึงแก้ไข/ยกเลิกไม่ได้')}</p>
        )}

        {/* Actions */}
        {mode === 'edit' ? (
          <div className="flex gap-3 pt-1">
            <Button variant="outline" onClick={() => setMode('view')} className="flex-1" disabled={busy}>
              {tr('ยกเลิก')}
            </Button>
            <Button onClick={save} className="flex-1" disabled={busy}>
              {busy ? tr('กำลังบันทึก...') : tr('บันทึก')}
            </Button>
          </div>
        ) : confirmDelete ? (
          <div className="space-y-2 pt-1">
            <p className="text-sm text-center text-gray-600">{tr('ยกเลิกคำขอซ้อมนี้?')}</p>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setConfirmDelete(false)} className="flex-1" disabled={busy}>
                {tr('ไม่')}
              </Button>
              <Button onClick={doDelete} className="flex-1 bg-red-600 hover:bg-red-700" disabled={busy}>
                {busy ? tr('กำลังยกเลิก...') : tr('ยกเลิกคำขอ')}
              </Button>
            </div>
          </div>
        ) : editable ? (
          <div className="flex gap-2 pt-1">
            <Button variant="outline" onClick={() => setMode('edit')} className="flex-1 gap-1">
              <Pencil className="h-4 w-4" />{' '}{tr('แก้ไข')}
            </Button>
            <Button
              variant="outline"
              onClick={() => setConfirmDelete(true)}
              className="flex-1 gap-1 text-red-600 border-red-200 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />{' '}{tr('ยกเลิก')}
            </Button>
          </div>
        ) : (
          <Button variant="outline" onClick={onClose} className="w-full mt-1">
            {tr('ปิด')}
          </Button>
        )}
      </div>
    </ModalShell>
  )
}

// ---- Modal shell ---------------------------------------------------------

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="bg-white w-full max-w-md rounded-2xl p-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="font-bold text-lg">{title}</h2>
            {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={tr('ปิด')}>
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
