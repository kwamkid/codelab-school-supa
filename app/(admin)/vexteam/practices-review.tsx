'use client'

// Admin review of parent practice proposals. Loads all proposals, filters by
// status (shared StatusFilterTabs with per-status counts) + team, and supports
// approve / reject / edit-time inline. Approving/editing notifies the parent.

import { useEffect, useState, useCallback, useMemo } from 'react'
import { authFetch } from '@/lib/auth-fetch'
import { toast } from 'sonner'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { TimeRangePicker } from '@/components/ui/time-range-picker'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { FormSelect, type FormSelectOption } from '@/components/ui/form-select'
import { StudentBadge } from '@/components/ui/student-badge'
import { StatusFilterTabs, type StatusFilterTab } from '@/components/ui/status-filter-tabs'
import { useBranch } from '@/contexts/BranchContext'
import { cn } from '@/lib/utils'
import { PracticeMonthView } from './practice-month-view'
import { RejectPracticeDialog } from './reject-practice-dialog'
import { SectionLoading } from '@/components/ui/loading'
import { EmptyState } from '@/components/ui/empty-state'
import { Check, X, CalendarClock, RotateCcw, Clock } from 'lucide-react'
import type { PracticeStatus } from '@/lib/vex/types'
import { Tooltip } from '@/components/ui/tooltip'
import { Pill } from '@/components/ui/pill'

interface PracticeRow {
  id: string
  team_id: string
  kid_id: string
  practice_date: string
  start_time: string | null
  end_time: string | null
  note: string | null
  status: PracticeStatus
  edited_by_admin: boolean
  created_at: string | null // เวลาที่ส่งคำขอเข้ามา
  reject_reason: string | null
  submitterType?: 'parent' | 'admin'
  submitterName?: string | null // ชื่อคนส่งคำขอ (ผู้ปกครองลงแทนกันได้ — ต้องรู้ว่าใครลง)
  kidNickname: string | null
  teamNumber: string | null
  teamName: string | null
  branch_id: string | null
  is_test?: boolean // admin "ทดลองกรอกฟอร์ม" row — own tab, never counted
}

interface TeamOption {
  id: string
  team_number: string
  name: string | null
  branch_id?: string | null
}

const STATUS_META: Record<PracticeStatus, { label: string; chip: string }> = {
  proposed: { label: 'รออนุมัติ', chip: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  approved: { label: 'อนุมัติแล้ว', chip: 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300' },
  rejected: { label: 'ไม่อนุมัติ', chip: 'bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-300' },
}

const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
function splitDate(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return { day: d, month: THAI_MONTHS_SHORT[m - 1] || '', year: String(y % 100).padStart(2, '0') }
}
function hhmm(t: string | null) {
  return t ? t.slice(0, 5) : ''
}

// "ส่งคำขอโดย {ใคร} เมื่อ {เวลา}" — ผู้ปกครองลงแทนกันได้ เลยต้องบอกชื่อคนส่งเสมอ
function submitterLine(p: PracticeRow): string | null {
  const at = requestedAt(p.created_at)
  if (p.submitterType === 'admin') {
    const who = p.submitterName ? `แอดมิน ${p.submitterName}` : 'แอดมิน'
    return at ? `เพิ่มโดย${who} เมื่อ ${at}` : `เพิ่มโดย${who}`
  }
  if (p.submitterName) {
    return at ? `ส่งคำขอโดย ${p.submitterName} เมื่อ ${at}` : `ส่งคำขอโดย ${p.submitterName}`
  }
  return at ? `ส่งคำขอเมื่อ ${at}` : null
}

// "ส่งคำขอเมื่อ" — timestamptz → เวลาไทยแบบสั้น (20 ก.ค. 14:51)
function requestedAt(ts: string | null) {
  if (!ts) return null
  const d = new Date(ts)
  if (isNaN(d.getTime())) return null
  const { day, month, year } = splitDate(
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  )
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `${day} ${month} ${year} ${hm} น.`
}

export function PracticesReview({
  teams,
  onPendingCount,
}: {
  teams: TeamOption[]
  onPendingCount?: (n: number) => void
}) {
  const { selectedBranchId } = useBranch()
  const [all, setAll] = useState<PracticeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<PracticeStatus | 'all' | 'test'>('proposed')
  // rows from the admin test form (is_test) — "ข้อมูลทดสอบ" tab only
  const [testRows, setTestRows] = useState<PracticeRow[]>([])
  const [teamFilter, setTeamFilter] = useState<string>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [view, setView] = useState<'list' | 'calendar'>('list')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      // Load ALL statuses once so the tab counts are accurate; filter client-side.
      const [res, testRes] = await Promise.all([
        authFetch('/api/admin/vex/practices?status=all'),
        authFetch('/api/admin/vex/practices?status=all&test=1'),
      ])
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'โหลดคำขอไม่สำเร็จ')
        return
      }
      const rows: PracticeRow[] = data.practices || []
      setAll(rows)
      setTestRows(testRes.ok ? ((await testRes.json()).practices || []) : [])
      onPendingCount?.(rows.filter((r) => r.status === 'proposed').length)
    } catch {
      toast.error('เกิดข้อผิดพลาด')
    } finally {
      setLoading(false)
    }
  }, [onPendingCount])

  useEffect(() => {
    load()
    // Reload when a practice is created/changed elsewhere (e.g. the
    // "เพิ่มการซ้อม" dialog in the page header).
    const onChanged = () => load()
    window.addEventListener('vex-practices-changed', onChanged)
    return () => window.removeEventListener('vex-practices-changed', onChanged)
  }, [load])

  // Scope by the top-bar branch first, then the team filter (status counts
  // reflect both).
  const teamScoped = useMemo(() => {
    let list = selectedBranchId ? all.filter((r) => r.branch_id === selectedBranchId) : all
    if (teamFilter !== 'all') list = list.filter((r) => r.team_id === teamFilter)
    return list
  }, [all, selectedBranchId, teamFilter])

  const counts = useMemo(
    () => ({
      proposed: teamScoped.filter((r) => r.status === 'proposed').length,
      approved: teamScoped.filter((r) => r.status === 'approved').length,
      rejected: teamScoped.filter((r) => r.status === 'rejected').length,
      all: teamScoped.length,
    }),
    [teamScoped]
  )

  const testScoped = useMemo(
    () => (teamFilter !== 'all' ? testRows.filter((r) => r.team_id === teamFilter) : testRows),
    [testRows, teamFilter]
  )

  const rows = useMemo(
    () =>
      statusFilter === 'test'
        ? testScoped
        : statusFilter === 'all'
        ? teamScoped
        : teamScoped.filter((r) => r.status === statusFilter),
    [teamScoped, testScoped, statusFilter]
  )

  // Team filter options (auto-searchable when >7). Scoped to the selected branch.
  const teamSearchOptions = useMemo<FormSelectOption[]>(() => {
    const scoped = selectedBranchId ? teams.filter((t) => t.branch_id === selectedBranchId) : teams
    return [
      { value: 'all', label: 'ทุกทีม' },
      ...scoped.map((t) => ({ value: t.id, label: `${t.team_number}${t.name ? ` — ${t.name}` : ''}` })),
    ]
  }, [teams, selectedBranchId])

  const filterTabs: StatusFilterTab[] = [
    { value: 'proposed', label: 'รออนุมัติ', count: counts.proposed, activeBg: 'bg-amber-500', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-700', inactiveCount: 'text-amber-700', always: true },
    { value: 'approved', label: 'อนุมัติแล้ว', count: counts.approved, activeBg: 'bg-green-600', inactiveBg: 'bg-green-50', inactiveLabel: 'text-green-700', inactiveCount: 'text-green-700', always: true },
    { value: 'rejected', label: 'ไม่อนุมัติ', count: counts.rejected, activeBg: 'bg-red-600', inactiveBg: 'bg-red-50', inactiveLabel: 'text-red-700', inactiveCount: 'text-red-700', always: true },
    { value: 'all', label: 'ทั้งหมด', count: counts.all, activeBg: 'bg-gray-700', inactiveBg: 'bg-gray-100', inactiveLabel: 'text-gray-600', inactiveCount: 'text-gray-700', always: true, separatorBefore: true },
    ...(testScoped.length ? [{ value: 'test', label: 'ข้อมูลทดสอบ', count: testScoped.length, activeBg: 'bg-amber-600', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-800', inactiveCount: 'text-amber-800' }] : []),
  ]

  const patch = async (id: string, body: any, successMsg: string) => {
    if (busyId) return null
    setBusyId(id)
    try {
      const res = await authFetch(`/api/admin/vex/practices/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'บันทึกไม่สำเร็จ')
        return null
      }
      toast.success(successMsg)
      setTestRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...data.practice } : r)))
      setAll((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, ...data.practice } : r))
        onPendingCount?.(next.filter((r) => r.status === 'proposed').length)
        return next
      })
      // Let the sidebar badge refresh its pending count.
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('vex-practices-changed'))
      return data.practice as PracticeRow
    } catch {
      toast.error('เกิดข้อผิดพลาด')
      return null
    } finally {
      setBusyId(null)
    }
  }

  const [rejectTarget, setRejectTarget] = useState<PracticeRow | null>(null)

  const review = (id: string, status: PracticeStatus) => {
    // ไม่อนุมัติต้องกรอกเหตุผลก่อน (dialog) — สถานะอื่น patch ตรง
    if (status === 'rejected') {
      const row = all.find((r) => r.id === id) || testRows.find((r) => r.id === id)
      if (row) setRejectTarget(row)
      return
    }
    return patch(id, { status }, status === 'approved' ? 'อนุมัติแล้ว' : 'ย้อนกลับเป็นรออนุมัติ')
  }

  return (
    <div className="space-y-4">
      {/* Filters: status tabs (shared) */}
      <div className="flex flex-col gap-3">
        <StatusFilterTabs tabs={filterTabs} value={statusFilter} onChange={(v) => setStatusFilter(v as any)} />

        {/* Searchable team filter (left) + list/calendar toggle (right) on one row.
            The select must be flex-1 min-w-0 (not w-full): w-full = 100% of the
            row, which shoves the toggle past the right edge on mobile. */}
        <div className="flex items-center gap-3">
          {teams.length > 1 && (
            <FormSelect
              options={teamSearchOptions}
              value={teamFilter}
              onValueChange={setTeamFilter}
              placeholder="ทุกทีม"
              searchPlaceholder="ค้นหาทีม..."
              className="flex-1 min-w-0 sm:max-w-xs"
            />
          )}
          <div className="ml-auto inline-flex rounded-md border overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setView('list')}
              className={cn('px-3 py-1.5 text-sm font-medium', view === 'list' ? 'bg-primary text-white' : 'bg-white text-gray-600 hover:bg-gray-50')}
            >
              รายการ
            </button>
            <button
              type="button"
              onClick={() => setView('calendar')}
              className={cn('px-3 py-1.5 text-sm font-medium border-l', view === 'calendar' ? 'bg-primary text-white' : 'bg-white text-gray-600 hover:bg-gray-50')}
            >
              ปฏิทิน
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <SectionLoading />
      ) : view === 'calendar' ? (
        // Calendar shows all (branch+team-scoped) practices coloured by status.
        <PracticeMonthView
          practices={teamScoped.map((p) => ({
            id: p.id,
            kid_id: p.kid_id,
            practice_date: p.practice_date,
            start_time: p.start_time,
            end_time: p.end_time,
            status: p.status,
            kidNickname: p.kidNickname,
            teamNumber: p.teamNumber,
          }))}
          onReview={review}
          busyId={busyId}
        />
      ) : rows.length === 0 ? (
        <EmptyState icon={CalendarClock} title="ไม่มีคำขอซ้อม" description="คำขอจากผู้ปกครองจะแสดงที่นี่" />
      ) : (
        <div className="grid gap-3">
          {rows.map((p) => {
            const d = splitDate(p.practice_date)
            const isEditing = editingId === p.id
            return (
              // py-0: the shared Card's own py-6 stacks with CardContent's
              // padding into ~36px of dead space top/bottom on mobile.
              <Card key={p.id} className="py-0">
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  {/* Prominent date block */}
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="shrink-0 w-14 text-center leading-none">
                      <div className="text-2xl font-bold text-gray-900">{d.day}</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">
                        {d.month} {d.year}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <EditTimeForm
                          practice={p}
                          busy={busyId === p.id}
                          onCancel={() => setEditingId(null)}
                          onSave={async (date, start, end, approve) => {
                            const body: any = { start_time: start || null, end_time: end || null }
                            // ส่ง practice_date เฉพาะตอนเปลี่ยนจริง — ส่งค่าเดิมไปเฉย ๆ
                            // จะโดน mark edited_by_admin ทั้งที่ไม่ได้แก้
                            if (date !== p.practice_date) body.practice_date = date
                            if (approve) body.status = 'approved'
                            const updated = await patch(
                              p.id,
                              body,
                              approve ? 'ปรับวัน/เวลา + อนุมัติแล้ว (แจ้งผู้ปกครองแล้ว)' : 'ปรับวัน/เวลาแล้ว (แจ้งผู้ปกครองแล้ว)'
                            )
                            if (updated) setEditingId(null)
                          }}
                        />
                      ) : (
                        <>
                          <div className="text-lg font-bold text-gray-900">
                            {p.start_time ? hhmm(p.start_time) : '—'}
                            {p.end_time ? <span className="text-gray-400 font-semibold"> - {hhmm(p.end_time)}</span> : ''}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap mt-1">
                            <StudentBadge name={p.kidNickname} />
                            {p.is_test && <Pill tone="amber" size="sm">ทดสอบ</Pill>}
                            <span className="text-sm text-gray-500">
                              {p.teamNumber}
                              {p.teamName ? ` (${p.teamName})` : ''}
                            </span>
                            {p.edited_by_admin && (
                              <Badge variant="outline" className="text-[10px]">แก้โดยแอดมิน</Badge>
                            )}
                          </div>
                          {p.note && <div className="text-xs text-gray-500 mt-1 truncate">{p.note}</div>}
                          {submitterLine(p) && (
                            <div className="text-xs text-gray-400 mt-1">{submitterLine(p)}</div>
                          )}
                          {p.status === 'rejected' && p.reject_reason && (
                            <div className="text-xs text-red-500 mt-1">
                              เหตุผลที่ไม่อนุมัติ: {p.reject_reason}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Actions — full labels; left-aligned on mobile (right-aligned
                      icons left a lopsided gap), right-aligned beside the info
                      from sm up. */}
                  {!isEditing && (
                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto flex-wrap justify-start sm:justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingId(p.id)}
                        disabled={busyId === p.id}
                        className="gap-1"
                      >
                        <Clock className="h-4 w-4" /> ปรับวัน/เวลา
                      </Button>
                      {p.status === 'proposed' ? (
                        <>
                          <Button
                            size="sm"
                            onClick={() => review(p.id, 'approved')}
                            disabled={busyId === p.id}
                            className="gap-1 bg-green-600 hover:bg-green-700"
                          >
                            <Check className="h-4 w-4" /> อนุมัติ
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => review(p.id, 'rejected')}
                            disabled={busyId === p.id}
                            className="gap-1 text-red-600 border-red-200 hover:bg-red-50"
                          >
                            <X className="h-4 w-4" /> ปฏิเสธ
                          </Button>
                        </>
                      ) : (
                        <>
                          <Badge className={STATUS_META[p.status].chip}>{STATUS_META[p.status].label}</Badge>
                          <Tooltip label="ย้อนกลับเป็นรออนุมัติ"><Button
                            size="sm"
                            variant="ghost"
                            onClick={() => review(p.id, 'proposed')}
                            disabled={busyId === p.id}
                            className="gap-1 text-gray-500"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </Button></Tooltip>
                        </>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <RejectPracticeDialog
        open={!!rejectTarget}
        summary={
          rejectTarget
            ? `${rejectTarget.kidNickname || '-'} (${rejectTarget.teamNumber || '-'}) — ${(() => {
                const d = splitDate(rejectTarget.practice_date)
                return `${d.day} ${d.month} ${d.year}`
              })()} ${hhmm(rejectTarget.start_time)}${rejectTarget.end_time ? `-${hhmm(rejectTarget.end_time)}` : ''}`
            : null
        }
        busy={!!rejectTarget && busyId === rejectTarget.id}
        onCancel={() => setRejectTarget(null)}
        onConfirm={async (reason) => {
          if (!rejectTarget) return
          const updated = await patch(
            rejectTarget.id,
            { status: 'rejected', reject_reason: reason },
            'ปฏิเสธแล้ว (แจ้งเหตุผลให้ผู้ปกครองแล้ว)'
          )
          if (updated) setRejectTarget(null)
        }}
      />
    </div>
  )
}

// Inline edit form (date + start/end time). `approve` on save commits the new
// date/time AND approves in one step.
function EditTimeForm({
  practice,
  busy,
  onSave,
  onCancel,
}: {
  practice: PracticeRow
  busy: boolean
  onSave: (date: string, start: string, end: string, approve: boolean) => void
  onCancel: () => void
}) {
  const [date, setDate] = useState<string | undefined>(practice.practice_date)
  const [start, setStart] = useState(hhmm(practice.start_time) || '09:00')
  const [end, setEnd] = useState(hhmm(practice.end_time) || '12:00')

  const validate = () => {
    if (!date) {
      toast.error('กรุณาเลือกวันซ้อม')
      return false
    }
    if (start && end && end <= start) {
      toast.error('เวลาสิ้นสุดต้องหลังเวลาเริ่ม')
      return false
    }
    return true
  }

  return (
    <div className="space-y-2">
      <div className="max-w-xs">
        <DateRangePicker mode="single" value={date} onChange={setDate} />
      </div>
      <TimeRangePicker
        startTime={start}
        endTime={end}
        onStartTimeChange={setStart}
        onEndTimeChange={setEnd}
        className="max-w-xs"
      />
      <div className="flex gap-2 flex-wrap">
        <Button size="sm" variant="outline" onClick={onCancel} disabled={busy}>
          ยกเลิก
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => validate() && onSave(date!, start, end, false)}
          disabled={busy}
        >
          บันทึก
        </Button>
        {practice.status === 'proposed' && (
          <Button
            size="sm"
            onClick={() => validate() && onSave(date!, start, end, true)}
            disabled={busy}
            className="gap-1 bg-green-600 hover:bg-green-700"
          >
            <Check className="h-4 w-4" /> {busy ? 'กำลังบันทึก...' : 'บันทึก + อนุมัติ'}
          </Button>
        )}
      </div>
    </div>
  )
}
