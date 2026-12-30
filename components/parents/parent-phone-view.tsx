'use client'

// components/parents/parent-phone-view.tsx — /parents on phones (app shell): search + filter sheet,
// status chips, one card per family (call button + children). State, data and actions stay in the page;
// desktop shows the DataTable.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, FlaskConical, Phone, RefreshCw, SlidersHorizontal, Trash2, UserPlus, UserRound } from 'lucide-react'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Field } from '@/components/ui/form-layout'
import { FormSelect, type FormSelectOption } from '@/components/ui/form-select'
import { ParentInfo, StudentInfo } from '@/components/ui/person-info'
import { Pill, type PillTone } from '@/components/ui/pill'
import { RowActionMenu } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { SkeletonRows } from '@/components/ui/skeleton'
import type { Parent, Student } from '@/types/models'

const PAGE = 20

type CourseStatus = 'active' | 'completed' | 'never' | 'mixed'

const COURSE: Record<CourseStatus, { label: string; tone: PillTone }> = {
  active: { label: 'กำลังเรียน', tone: 'green' },
  completed: { label: 'จบคอร์สแล้ว', tone: 'orange' },
  mixed: { label: 'จบคอร์สแล้ว', tone: 'orange' },
  never: { label: 'ยังไม่ลงคอร์ส', tone: 'gray' },
}

export interface ParentCardData extends Parent {
  students: (Student & { enrollments: { branchId: string }[]; enrollmentStatus?: CourseStatus })[]
  isTest?: boolean
}

export function ParentPhoneView<T extends ParentCardData>({
  parents, loading, search, onSearch, chips, activeChip, onChip, branch, branchOptions, onBranch,
  emptyText, canManage, deletingId, onDelete, onScanLine, scanning,
}: {
  parents: T[]
  loading: boolean
  search: string
  onSearch: (value: string) => void
  chips: { value: string; label: string; count: number }[]
  activeChip: string
  onChip: (value: string) => void
  /** 'all' or a branch id */
  branch: string
  branchOptions: FormSelectOption[]
  onBranch: (value: string) => void
  emptyText: string
  /** admins: LINE check and the test form in the filter sheet */
  canManage: boolean
  deletingId: string | null
  /** super admin only, omitted for everyone else */
  onDelete?: (parent: T) => void
  onScanLine: () => void
  scanning: boolean
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  useEffect(() => setLimit(PAGE), [search, activeChip, branch])
  const filtered = branch !== 'all'

  return (
    <div className="space-y-3 pb-16">
      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={onSearch} placeholder="ค้นหาผู้ปกครอง เด็ก เบอร์โทร" className="app-search min-w-0 flex-1" />
        <button type="button" onClick={() => setSheetOpen(true)} className="class-filter-btn m-pressable"
          aria-label={filtered ? 'ตัวกรอง ใช้อยู่ 1 อย่าง' : 'ตัวกรอง'}>
          <SlidersHorizontal />
          {filtered && <span className="class-filter-count num">1</span>}
        </button>
      </div>

      <div className="app-chips" role="group" aria-label="สถานะผู้ปกครอง">
        {chips.map((c) => (
          <button key={c.value} type="button" aria-pressed={c.value === activeChip} onClick={() => onChip(c.value)} className="app-chip m-pressable">
            {c.label} {!loading && <span className="num opacity-80">{c.count}</span>}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="soft-card py-4"><SkeletonRows count={6} /></div>
      ) : parents.length === 0 ? (
        <p className="soft-card soft-card-note">{emptyText}</p>
      ) : (
        parents.slice(0, limit).map((p) => (
          <ParentCard key={p.id} parent={p} deleting={deletingId === p.id} onDelete={onDelete && (() => onDelete(p))} />
        ))
      )}

      {!loading && parents.length > limit && (
        <Button variant="secondary" className="w-full" onClick={() => setLimit((n) => n + PAGE)}>
          ดูเพิ่ม (เหลืออีก {parents.length - limit} คน)
        </Button>
      )}

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>ตัวกรอง</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="สาขาที่เรียนหรือสนใจ">
              <FormSelect value={branch} onValueChange={onBranch} options={branchOptions} searchPlaceholder="ค้นหาสาขา..." />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => onBranch('all')}>ล้างตัวกรอง</Button>
              <Button onClick={() => setSheetOpen(false)}>ดู {parents.length} คน</Button>
            </div>
            {canManage && (
              <div className="border-t pt-4">
                <Button variant="ghost" className="w-full" disabled={scanning} onClick={() => { setSheetOpen(false); onScanLine() }}>
                  <RefreshCw className="h-4 w-4" />{scanning ? 'กำลังตรวจสอบ...' : 'ตรวจสอบสถานะ LINE'}
                </Button>
                <Button variant="ghost" className="w-full" asChild>
                  <Link href="/parents/test"><FlaskConical className="h-4 w-4" />ทดลองกรอกฟอร์ม</Link>
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ParentCard({ parent: p, deleting, onDelete }: { parent: ParentCardData; deleting: boolean; onDelete?: () => void }) {
  const confirm = useConfirm()
  const branches = Array.from(new Set(p.students.flatMap((s) => s.enrollments.map((e) => e.branchId))))
  const shownBranches = branches.length ? branches : p.preferredBranchId ? [p.preferredBranchId] : []

  const askDelete = async () => {
    const ok = await confirm({
      title: 'ยืนยันการลบผู้ปกครอง',
      description: `คุณต้องการลบ ${p.displayName} ใช่หรือไม่? ต้องลบข้อมูลนักเรียนทั้งหมดก่อนจึงจะลบผู้ปกครองได้`,
      confirmText: 'ลบผู้ปกครอง',
      destructive: true,
    })
    if (ok) onDelete?.()
  }

  return (
    <article className="soft-card class-card">
      <div className="space-y-2.5 py-3.5">
        <div className="class-card-tags">
          {p.isTest && <Pill tone="amber" size="sm">ทดสอบ</Pill>}
          {!p.lineUserId
            ? <Pill size="sm">ยังไม่ผูก LINE</Pill>
            : p.lineFriendState === 'not_friend'
              ? <Pill tone="red" size="sm">ยังไม่แอด LINE OA</Pill>
              : <Pill tone="green" size="sm">ผูก LINE แล้ว</Pill>}
          {shownBranches.map((id) => <BranchBadge key={id} branchId={id} size="sm" />)}
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/parents/${p.id}`} className="m-pressable block min-w-0 flex-1 space-y-1">
            <ParentInfo name={p.displayName} imageUrl={p.pictureUrl} show={[]} size="lg" className="trial-card-kid" />
            <span className="num block pl-12 text-muted-foreground">{p.phone || 'ไม่มีเบอร์โทร'}</span>
          </Link>
          {p.phone && (
            <a href={`tel:${p.phone}`} aria-label={`โทรหา ${p.displayName}`} data-tone="green" className="follow-call m-pressable"><Phone /></a>
          )}
        </div>
      </div>

      {p.students.length > 0 ? (
        <div className="border-t border-border">
          {p.students.map((s) => {
            const course = COURSE[s.enrollmentStatus ?? 'never']
            return (
              <Link key={s.id} href={`/parents/${p.id}/students/${s.id}/edit`} className="soft-row m-pressable">
                <StudentInfo
                  student={{ name: s.name, nickname: s.nickname, imageUrl: s.profileImage, birthdate: s.birthdate, schoolName: s.schoolName, gradeLevel: s.gradeLevel }}
                  nicknameFirst
                  className="flex-1"
                />
                {s.isActive ? <Pill tone={course.tone} size="sm" className="shrink-0">{course.label}</Pill> : <Pill tone="red" size="sm" className="shrink-0">ไม่ใช้งาน</Pill>}
                <ChevronRight className="soft-row-chevron" aria-hidden />
              </Link>
            )
          })}
        </div>
      ) : (
        <Link href={`/parents/${p.id}/students/new?returnTo=/parents`} className="soft-row m-pressable border-t text-muted-foreground">
          <UserPlus className="size-5 shrink-0" /><span className="flex-1">ยังไม่มีเด็ก แตะเพื่อเพิ่ม</span>
        </Link>
      )}

      <div className="class-card-corner">
        <RowActionMenu label="จัดการผู้ปกครอง">
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild className="min-h-11 text-base">
              <Link href={`/parents/${p.id}`}><UserRound />ดูและแก้ไขข้อมูล</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11 text-base">
              <Link href={`/parents/${p.id}/students/new?returnTo=/parents`}><UserPlus />เพิ่มนักเรียน</Link>
            </DropdownMenuItem>
            {onDelete && (
              <DropdownMenuItem variant="destructive" disabled={deleting} onSelect={askDelete} className="min-h-11 text-base">
                <Trash2 />ลบผู้ปกครอง
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </RowActionMenu>
      </div>
    </article>
  )
}
