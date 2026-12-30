'use client'

// components/classes/class-phone-view.tsx — /classes on phones (app shell): search + filter sheet,
// status chips, one card per class. Filter state and data stay in the page; desktop shows the DataTable.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Pencil, RefreshCw, SlidersHorizontal, Trash2 } from 'lucide-react'
import { usePermissions } from '@/components/auth/permission-guard'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Field } from '@/components/ui/form-layout'
import { FormSelect, type FormSelectOption } from '@/components/ui/form-select'
import { Pill, type PillTone } from '@/components/ui/pill'
import { RowActionMenu } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { Skeleton, SkeletonRows } from '@/components/ui/skeleton'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { getClient } from '@/lib/supabase/client'
import { bangkokToday, thaiDateLabel } from '@/lib/format'
import { formatCurrency, formatDate, getDayName } from '@/lib/utils'
import type { Class } from '@/types/models'

/** 'yy' year so the end date fits next to the session count */
const shortDate = (d: Date) => thaiDateLabel(d?.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }))

const PAGE = 20

const STATUS: Record<Class['status'], { label: string; tone: PillTone }> = {
  draft: { label: 'ร่าง', tone: 'gray' },
  published: { label: 'เปิดรับสมัคร', tone: 'blue' },
  started: { label: 'กำลังเรียน', tone: 'green' },
  completed: { label: 'จบแล้ว', tone: 'gray' },
  cancelled: { label: 'ยกเลิก', tone: 'red' },
}

/** One chip = a status, or a seat/start preset over the running classes. */
export interface ClassChip { status: string; availability: string; label: string; count: number; always?: boolean }

export interface ClassFilters { search: string; status: string; subject: string; teacher: string; availability: string }

export interface ClassCardInfo {
  subject?: { name: string; color?: string }
  teacher?: string
  room?: string
  branch?: string
  /** sessions already held */
  done: number
}

/** classes with a real (not cancelled) session today — days of week alone would ignore holidays and shifts */
function useClassesToday() {
  const today = bangkokToday()
  const { data } = useQuery({
    queryKey: ['classesToday', today],
    queryFn: async () => {
      const { data: rows, error } = await getClient()
        .from('class_schedules').select('class_id').eq('session_date', today).neq('status', 'cancelled')
      if (error) throw error
      return (rows as { class_id: string }[]).map((r) => r.class_id)
    },
    staleTime: 5 * 60 * 1000,
  })
  return useMemo(() => new Set(data), [data])
}

export function ClassPhoneView({
  classes, loading, loadingInfo, info, showBranch, chips, filters, onFilters,
  subjectOptions, teacherOptions, availabilityOptions, emptyText, deletingId, onDelete, onUpdateStatuses, updatingStatuses,
}: {
  classes: Class[]
  loading: boolean
  /** subject / teacher / room names still loading */
  loadingInfo: boolean
  info: (cls: Class) => ClassCardInfo
  showBranch: boolean
  chips: ClassChip[]
  filters: ClassFilters
  onFilters: (patch: Partial<ClassFilters>) => void
  subjectOptions: FormSelectOption[]
  teacherOptions: FormSelectOption[]
  availabilityOptions: FormSelectOption[]
  emptyText: string
  deletingId: string | null
  onDelete: (id: string, name: string) => void
  /** super admin only — omitted for everyone else */
  onUpdateStatuses?: () => void
  updatingStatuses: boolean
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const today = useClassesToday()
  const { canEdit } = usePermissions()
  const editable = canEdit()

  const filterKey = Object.values(filters).join('|')
  useEffect(() => setLimit(PAGE), [filterKey])

  // today's classes first, the rest keep the page's order
  const rows = useMemo(
    () => [...classes].sort((a, b) => Number(today.has(b.id)) - Number(today.has(a.id))),
    [classes, today],
  )

  const visibleChips = chips.filter((c) => c.always || c.count > 0 || (c.status === filters.status && c.availability === filters.availability))
  const exactChip = visibleChips.find((c) => c.status === filters.status && c.availability === filters.availability)
  const activeChip = exactChip ?? visibleChips.find((c) => c.status === filters.status && c.availability === 'all')
  // what the chips do not show already
  const hiddenFilters = [filters.subject !== 'all', filters.teacher !== 'all', !exactChip && filters.availability !== 'all'].filter(Boolean).length

  return (
    <div className="space-y-3 pb-16">
      <div className="flex items-center gap-2">
        <SearchInput
          value={filters.search}
          onChange={(search) => onFilters({ search })}
          placeholder="ค้นหาชื่อคลาส รหัสคลาส"
          className="app-search min-w-0 flex-1"
        />
        <button type="button" onClick={() => setSheetOpen(true)} className="class-filter-btn m-pressable"
          aria-label={hiddenFilters ? `ตัวกรอง ใช้อยู่ ${hiddenFilters} อย่าง` : 'ตัวกรอง'}>
          <SlidersHorizontal />
          {hiddenFilters > 0 && <span className="class-filter-count num">{hiddenFilters}</span>}
        </button>
      </div>

      <div className="app-chips" role="group" aria-label="สถานะคลาส">
        {visibleChips.map((c) => (
          <button
            key={`${c.status}-${c.availability}`}
            type="button"
            aria-pressed={c === activeChip}
            onClick={() => onFilters({ status: c.status, availability: c.availability })}
            className="app-chip m-pressable"
          >
            {c.label} {!loading && <span className="num opacity-80">{c.count}</span>}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="soft-card py-4"><SkeletonRows count={5} /></div>
      ) : rows.length === 0 ? (
        <p className="soft-card soft-card-note">{emptyText}</p>
      ) : (
        rows.slice(0, limit).map((cls) => (
          <ClassCard
            key={cls.id}
            cls={cls}
            info={info(cls)}
            loadingInfo={loadingInfo}
            today={today.has(cls.id)}
            showStatus={filters.status !== cls.status}
            showBranch={showBranch}
            editable={editable}
            deleting={deletingId === cls.id}
            onDelete={onDelete}
          />
        ))
      )}

      {!loading && rows.length > limit && (
        <Button variant="outline" className="w-full" onClick={() => setLimit((n) => n + PAGE)}>
          ดูเพิ่ม (เหลืออีก {rows.length - limit} คลาส)
        </Button>
      )}

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>ตัวกรอง</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="วิชา">
              <FormSelect value={filters.subject} onValueChange={(subject) => onFilters({ subject })} options={subjectOptions} searchPlaceholder="ค้นหาวิชา..." />
            </Field>
            <Field label="ครู">
              <FormSelect value={filters.teacher} onValueChange={(teacher) => onFilters({ teacher })} options={teacherOptions} searchPlaceholder="ค้นหาครู..." />
            </Field>
            <Field label="ที่นั่งและวันเริ่ม">
              <FormSelect value={filters.availability} onValueChange={(availability) => onFilters({ availability })} options={availabilityOptions} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => onFilters({ subject: 'all', teacher: 'all', availability: 'all' })}>ล้างตัวกรอง</Button>
              <Button onClick={() => setSheetOpen(false)}>ดู {rows.length} คลาส</Button>
            </div>
            {onUpdateStatuses && (
              <div className="border-t pt-4">
                <Button variant="ghost" className="w-full" disabled={updatingStatuses}
                  onClick={() => { setSheetOpen(false); onUpdateStatuses() }}>
                  <RefreshCw className="h-4 w-4" />อัปเดตสถานะคลาส
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ClassCard({ cls, info, loadingInfo, today, showStatus, showBranch, editable, deleting, onDelete }: {
  cls: Class; info: ClassCardInfo; loadingInfo: boolean; today: boolean; showStatus: boolean; showBranch: boolean
  editable: boolean; deleting: boolean; onDelete: (id: string, name: string) => void
}) {
  const confirm = useConfirm()
  const status = STATUS[cls.status]
  const running = cls.status === 'published' || cls.status === 'started'
  const full = cls.enrolledCount >= cls.maxStudents
  const seats = cls.maxStudents > 0 ? cls.enrolledCount / cls.maxStudents : 0
  const total = cls.totalSessions || 0
  const deletable = cls.enrolledCount <= 0 || cls.status === 'cancelled'
  const days = cls.daysOfWeek.map((d) => getDayName(d)).join(', ')

  const askDelete = async () => {
    const ok = await confirm({
      title: 'ยืนยันการลบคลาส',
      description: `คุณแน่ใจหรือไม่ที่จะลบคลาส "${cls.name}"? การกระทำนี้ไม่สามารถยกเลิกได้`,
      confirmText: 'ลบคลาส',
      destructive: true,
    })
    if (ok) onDelete(cls.id, cls.name)
  }

  return (
    <article className="soft-card class-card">
      <Link href={`/classes/${cls.id}`} className="class-card-main m-pressable">
        <span className="class-card-tags">
          {loadingInfo ? <Skeleton className="h-6 w-24" /> : info.subject && <SubjectBadge name={info.subject.name} color={info.subject.color} size="sm" />}
          {today && running && <Pill tone="green" size="sm">วันนี้</Pill>}
          {showStatus && <Pill tone={status?.tone ?? 'red'} size="sm">{status?.label ?? 'ไม่ระบุ'}</Pill>}
          {cls.status === 'published' && new Date(cls.startDate).getTime() > Date.now() && (
            <Pill tone="amber" size="sm">เริ่ม {shortDate(cls.startDate)}</Pill>
          )}
          {showBranch && !loadingInfo && <BranchBadge branchId={cls.branchId} name={info.branch} size="sm" />}
        </span>

        <span className="block min-w-0">
          <span className="block text-lg font-bold leading-snug">
            {days} <span className="num whitespace-nowrap">{cls.startTime?.substring(0, 5)}-{cls.endTime?.substring(0, 5)}</span>
          </span>
          <span className="block truncate text-muted-foreground">
            {loadingInfo ? 'กำลังโหลด...' : [info.teacher && `ครู${info.teacher.replace(/^ครู\s*/, '')}`, info.room].filter(Boolean).join(' · ')}
          </span>
          <span className="flex items-baseline gap-2 text-sm text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">{cls.name === cls.code ? cls.name : `${cls.name} · ${cls.code}`}</span>
            <span className="num shrink-0">{formatCurrency(cls.pricing.totalPrice)}</span>
          </span>
        </span>

        <span className="grid grid-cols-2 gap-4">
          <span className="class-meter" data-tone={full ? 'red' : seats >= 0.8 ? 'yellow' : 'green'}>
            <span className="class-meter-label">
              <span className="num font-semibold">{cls.enrolledCount}/{cls.maxStudents} คน</span>
              <span className="tone-ink num font-semibold">{full ? 'เต็ม' : `ว่าง ${cls.maxStudents - cls.enrolledCount}`}</span>
            </span>
            <span className="class-meter-bar"><span style={{ width: `${Math.min(100, Math.round(seats * 100))}%` }} /></span>
          </span>
          <span className="class-meter" data-tone="blue">
            <span className="class-meter-label">
              <span className="num font-semibold">{info.done > 0 ? `${info.done}/${total}` : total} ครั้ง</span>
              <span className="num truncate text-muted-foreground">ถึง {shortDate(cls.endDate)}</span>
            </span>
            <span className="class-meter-bar"><span style={{ width: `${total > 0 ? Math.min(100, Math.round((info.done / total) * 100)) : 0}%` }} /></span>
          </span>
        </span>
      </Link>

      <div className="class-card-corner">
        {editable ? (
          <RowActionMenu label="จัดการคลาส">
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild className="min-h-11 text-base">
                <Link href={`/classes/${cls.id}/edit`}><Pencil />แก้ไข</Link>
              </DropdownMenuItem>
              {deletable && (
                <DropdownMenuItem variant="destructive" disabled={deleting} onSelect={askDelete} className="min-h-11 text-base">
                  <Trash2 />ลบคลาส
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </RowActionMenu>
        ) : (
          <ChevronRight className="soft-row-chevron" aria-hidden />
        )}
      </div>
    </article>
  )
}
