'use client'

// ติดตามลูกค้า — งานโทรเชียร์ขาย/รักษาลูกค้า 3 แบบในหน้าเดียว (super_admin + branch_admin)
//   1) ทดลองเรียนแล้วหายไป  — มาทดลองแล้วครอบครัวยังไม่สมัคร
//   2) เด็กเสี่ยงเลิกเรียน   — ไม่ได้มาเรียนติดกันหลายคาบ
//   3) จะจบคอร์ส           — คลาสจบเร็ว ๆ นี้ และยังไม่ได้ลงคอร์สต่อ
// ทุกรายการมีสถานะ ยังไม่ติดต่อ / ติดต่อแล้ว (+ผลการคุย) / ติดต่อไม่ได้ — ด้านบนสรุป "ยังไม่ติดต่อกี่คน"
// (แยกสาขาเมื่อดูทุกสาขา) ให้ CEO ตามงานได้ · แอดมินสาขาเห็นเฉพาะสาขาตัวเอง (API clamp)
// สถานะผูกกับ "รอบ" (episode) — งานรอบใหม่ (ขาดรอบใหม่/ทดลองครั้งใหม่) กลับเป็น "ยังไม่ติดต่อ"
// ข้อมูล: GET /api/admin/followups · บันทึก: POST /api/admin/followups

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { CalendarX2, ClipboardCheck, Phone, PhoneCall, RefreshCw, TestTube, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { authFetch } from '@/lib/auth-fetch'
import { useAdminJson } from '@/hooks/useAdminJson'
import { useBranch } from '@/contexts/BranchContext'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { FormSelect } from '@/components/ui/form-select'
import { SearchInput } from '@/components/ui/search-input'
import { StatusFilterTabs } from '@/components/ui/status-filter-tabs'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { PageLoading } from '@/components/ui/loading'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { Pill, type PillTone } from '@/components/ui/pill'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { thaiDateLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { BranchBadge } from '@/components/ui/branch-badge'
import { type KpiGradient } from '@/components/ui/kpi-card'
import { Tooltip } from '@/components/ui/tooltip'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Section } from '@/components/ui/section'
import { Notice } from '@/components/ui/notice'
import { ParentInfo, StudentInfo } from '@/components/ui/person-info'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { RowActions, RowAction } from '@/components/ui/row-actions'

// ---------- types ----------

type Kind = 'trial' | 'at_risk' | 'ending'
type FollowStatus = 'contacted' | 'no_answer'
type RowStatus = 'pending' | FollowStatus | 'renewed'

interface Followup { status: FollowStatus; reason: string | null; note: string | null; by: string | null; at: string; episode?: string }

interface Base {
  branchId: string
  branchName: string
  parentName: string | null
  parentPhone: string | null
  parentId?: string | null
  subject: string
  subjectColor?: string | null
  studentImage?: string | null
  teacher: string | null
  episode: string
  followup: Followup | null
  history: Followup[]
}
interface TrialRow extends Base {
  sessionId: string; bookingId: string; studentName: string; trialDate: string; daysAgo: number
  trialCount: number; feedback: string | null; contactNote: string | null; existingCustomer: boolean
}
interface AtRiskRow extends Base {
  enrollmentId: string; studentName: string; studentNickname: string | null; classId: string; classCode: string
  streak: number; absent: number; excused: number; lastPresent: string | null; lastChecked: string | null
}
interface EndingRow extends Base {
  enrollmentId: string; studentName: string; studentNickname: string | null; classId: string; classCode: string
  endDate: string; daysLeft: number; sessionsLeft: number; renewedTo: { subject: string; startDate: string } | null
}
interface Data { trial: TrialRow[]; atRisk: AtRiskRow[]; ending: EndingRow[] }

type AnyRow = TrialRow | AtRiskRow | EndingRow

// ---------- config ----------

const KIND_META: Record<Kind, { label: string; icon: typeof TestTube; gradient: KpiGradient; who: string; todo: string }> = {
  trial: { label: 'ทดลองเรียนแล้วหายไป', icon: TestTube, gradient: 'violet',
    who: 'มาทดลองเรียนแล้ว แต่ครอบครัวยังไม่สมัครคอร์สไหนเลย (เทียบจากเบอร์โทร)',
    todo: 'โทรชวนสมัคร' },
  at_risk: { label: 'เด็กเสี่ยงเลิกเรียน', icon: UserX, gradient: 'rose',
    who: 'เด็กที่ไม่ได้มาเรียน (ขาด / ลา / ป่วย) ติดกันหลายคาบล่าสุด',
    todo: 'โทรถามสาเหตุ' },
  ending: { label: 'จะจบคอร์ส', icon: CalendarX2, gradient: 'amber',
    who: 'คลาสจะจบเร็ว ๆ นี้ และเด็กยังไม่ได้ลงคอร์สต่อ',
    todo: 'โทรชวนลงคอร์สต่อ' },
}

const KINDS: Kind[] = ['trial', 'at_risk', 'ending']

const REASONS: Record<Kind, string[]> = {
  trial: ['สนใจ รอเปิดรุ่น/รอจังหวะ', 'ขอคิดก่อน', 'ราคาสูงไป', 'เวลาเรียนไม่สะดวก', 'ไกล / การเดินทาง', 'เด็กไม่ชอบ', 'เลือกที่อื่นแล้ว', 'สมัครแล้ว', 'อื่น ๆ'],
  at_risk: ['ป่วย / บาดเจ็บ', 'ติดธุระ / เดินทาง', 'เวลาเรียนไม่สะดวก', 'เด็กไม่อยากเรียน / เรียนไม่ทัน', 'ค่าใช้จ่าย', 'ย้ายบ้าน / ย้ายโรงเรียน', 'จะกลับมาเรียน', 'จะเลิกเรียน', 'อื่น ๆ'],
  ending: ['จะลงคอร์สต่อ', 'รอเปิดรุ่นถัดไป', 'ขอคิดก่อน', 'ราคา', 'เวลาเรียนไม่สะดวก', 'เด็กอยากพัก', 'จะเลิกเรียน', 'อื่น ๆ'],
}

const STATUS_META: Record<RowStatus, { label: string; tone: PillTone }> = {
  pending: { label: 'ยังไม่ติดต่อ', tone: 'red' },
  no_answer: { label: 'ติดต่อไม่ได้', tone: 'amber' },
  contacted: { label: 'ติดต่อแล้ว', tone: 'green' },
  renewed: { label: 'ลงต่อแล้ว', tone: 'emerald' },
}

const WINDOW_OPTIONS: Record<Kind, { value: string; label: string }[]> = {
  trial: [{ value: '30', label: 'ทดลองใน 30 วัน' }, { value: '60', label: 'ทดลองใน 60 วัน' }, { value: '120', label: 'ทดลองใน 120 วัน' }, { value: '365', label: 'ทดลองใน 1 ปี' }],
  at_risk: [{ value: '2', label: 'ขาดติดกัน 2 ครั้งขึ้นไป' }, { value: '3', label: 'ขาดติดกัน 3 ครั้งขึ้นไป' }, { value: '4', label: 'ขาดติดกัน 4 ครั้งขึ้นไป' }],
  ending: [{ value: '14', label: 'จบใน 14 วัน' }, { value: '30', label: 'จบใน 30 วัน' }, { value: '60', label: 'จบใน 60 วัน' }],
}

const refIdOf = (kind: Kind, r: AnyRow) => (kind === 'trial' ? (r as TrialRow).sessionId : (r as AtRiskRow | EndingRow).enrollmentId)
const nameOf = (r: AnyRow) => ('studentNickname' in r && r.studentNickname) || r.studentName

function statusOf(kind: Kind, r: AnyRow): RowStatus {
  if (kind === 'ending' && (r as EndingRow).renewedTo) return 'renewed'
  return r.followup?.status ?? 'pending'
}

function dateTimeLabel(iso: string) {
  const d = new Date(iso)
  const ymd = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
  const hm = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })
  return `${thaiDateLabel(ymd)} ${hm}`
}

function tally(kind: Kind, rows: AnyRow[]) {
  const t = { total: rows.length, pending: 0, no_answer: 0, contacted: 0, renewed: 0 }
  for (const r of rows) t[statusOf(kind, r)]++
  return t
}

// ---------- page ----------

export default function FollowupsPage() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <Followups />
    </RoleGate>
  )
}

function Followups() {
  const { selectedBranchId, isAllBranches } = useBranch()
  const [kind, setKind] = useState<Kind>('trial')
  const [status, setStatus] = useState<RowStatus | 'all'>('pending')
  const [search, setSearch] = useState('')
  const [windows, setWindows] = useState<Record<Kind, string>>({ trial: '120', at_risk: '2', ending: '30' })
  const [editing, setEditing] = useState<{ kind: Kind; row: AnyRow } | null>(null)

  // deep link: /followups#at_risk (plain hash — survives without useSearchParams/Suspense)
  useEffect(() => {
    const h = window.location.hash.slice(1)
    if (h === 'trial' || h === 'at_risk' || h === 'ending') setKind(h)
  }, [])

  const qs = new URLSearchParams({ trialDays: windows.trial, minStreak: windows.at_risk, endingDays: windows.ending })
  if (selectedBranchId) qs.set('branchId', selectedBranchId)
  usePageRefresh() // the list is useAdminJson → refreshes by itself
  const { data, loading, reload } = useAdminJson<Data>(`/api/admin/followups?${qs}`, 'โหลดรายชื่อไม่สำเร็จ')

  const lists: Record<Kind, AnyRow[]> = useMemo(() => ({
    trial: data?.trial ?? [], at_risk: data?.atRisk ?? [], ending: data?.ending ?? [],
  }), [data])

  const rows = lists[kind]
  const searched = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) => [r.studentName, 'studentNickname' in r ? r.studentNickname : null, r.parentName, r.parentPhone, r.subject]
      .some((v) => v?.toLowerCase().includes(q)))
  }, [rows, search])
  const t = tally(kind, searched)
  const list = status === 'all' ? searched : searched.filter((r) => statusOf(kind, r) === status)

  // CEO view: ยังไม่ติดต่อ แยกสาขา × ประเภท
  const byBranch = useMemo(() => {
    const map = new Map<string, { id: string; name: string } & Record<Kind, { total: number; pending: number }>>()
    for (const k of KINDS) {
      for (const r of lists[k]) {
        const x = map.get(r.branchId) ?? { id: r.branchId, name: r.branchName, trial: { total: 0, pending: 0 }, at_risk: { total: 0, pending: 0 }, ending: { total: 0, pending: 0 } }
        x[k].total++
        if (statusOf(k, r) === 'pending') x[k].pending++
        map.set(r.branchId, x)
      }
    }
    return Array.from(map.values())
  }, [lists])

  if (loading && !data) return <PageLoading />

  type BranchRow = (typeof byBranch)[number]
  const branchColumns: DataTableColumn<BranchRow>[] = [
    { key: 'name', label: 'สาขา', alwaysVisible: true, defaultWidth: 180, sortValue: (b) => b.name,
      render: (b) => <BranchBadge branchId={b.id} name={b.name} /> },
    ...KINDS.map((k): DataTableColumn<BranchRow> => ({
      key: k, label: KIND_META[k].label, align: 'right', defaultWidth: 260,
      sortValue: (b) => b[k].pending,
      render: (b) => (
        <span className="num">
          <span className={cn(b[k].pending && 'text-red-600 font-semibold')}>{b[k].pending}</span> / {b[k].total}
        </span>
      ),
    })),
  ]

  const whenSort = (r: AnyRow) =>
    kind === 'trial' ? (r as TrialRow).trialDate : kind === 'at_risk' ? (r as AtRiskRow).streak : (r as EndingRow).endDate
  const statusRank: Record<RowStatus, number> = { pending: 0, no_answer: 1, contacted: 2, renewed: 3 }

  const columns: DataTableColumn<AnyRow>[] = [
    {
      key: 'student', label: 'นักเรียน', alwaysVisible: true, defaultWidth: 160, sortValue: (r) => nameOf(r),
      render: (r) => (
        <>
          <StudentInfo
            student={{ name: r.studentName, nickname: 'studentNickname' in r ? r.studentNickname : null, imageUrl: r.studentImage }}
            show={['nickname']}
            size="sm"
          />
          {kind === 'trial' && (r as TrialRow).existingCustomer && <Pill tone="indigo" size="xs" className="mt-1">ลูกค้าเก่า</Pill>}
        </>
      ),
    },
    {
      key: 'parent', label: 'ผู้ปกครอง', defaultWidth: 170, sortValue: (r) => r.parentName,
      render: (r) => <ParentInfo name={r.parentName} phone={r.parentPhone} show={['phone']} size="sm" href={r.parentId ? `/parents/${r.parentId}` : undefined} />,
    },
    {
      key: 'class', label: kind === 'trial' ? 'ทดลองเรียน' : 'คลาส', defaultWidth: 190, sortValue: (r) => r.subject,
      render: (r) => (
        <div className="min-w-0">
          <Link href={kind === 'trial' ? `/trial/${(r as TrialRow).bookingId}` : `/classes/${(r as AtRiskRow).classId}`} className="inline-flex max-w-full hover:opacity-80">
            <SubjectBadge name={r.subject} color={r.subjectColor} wrap />
          </Link>
          {(kind !== 'trial' || r.teacher) && (
            <div className="mt-1 text-sm text-gray-500 line-clamp-1 break-all">
              {kind !== 'trial' && (r as AtRiskRow).classCode}
              {r.teacher && `${kind !== 'trial' ? ' · ' : ''}ครู${r.teacher}`}
            </div>
          )}
          {isAllBranches && r.branchName && <div className="mt-1"><BranchBadge branchId={r.branchId} name={r.branchName} size="xs" /></div>}
        </div>
      ),
    },
    {
      key: 'when', label: kind === 'trial' ? 'มาทดลองเมื่อ' : kind === 'at_risk' ? 'ไม่ได้มาเรียน' : 'คลาสจบวันไหน', defaultWidth: 160, sortValue: whenSort,
      render: (r) => {
        if (kind === 'trial') {
          const x = r as TrialRow
          return (
            <div className="num">
              <div>{thaiDateLabel(x.trialDate)}</div>
              <div className="text-sm text-gray-500">{x.daysAgo} วันก่อน{x.trialCount > 1 && ` · มา ${x.trialCount} ครั้ง`}</div>
            </div>
          )
        }
        if (kind === 'at_risk') {
          const x = r as AtRiskRow
          const counts = [x.absent ? `ขาด ${x.absent}` : null, x.excused ? `ลา/ป่วย ${x.excused}` : null].filter(Boolean).join(' · ')
          return (
            <div className="num">
              <Pill tone={x.streak >= 3 ? 'red' : 'amber'} size="sm">ไม่มา {x.streak} คาบติดกัน</Pill>
              {counts && <div className="mt-1 text-sm">{counts}</div>}
              <div className="text-sm text-gray-500">มาล่าสุด {x.lastPresent ? thaiDateLabel(x.lastPresent) : 'ยังไม่เคยมา'}</div>
            </div>
          )
        }
        const x = r as EndingRow
        return (
          <div className="num">
            <div>{thaiDateLabel(x.endDate)}</div>
            <div className="text-sm text-gray-500">อีก {x.daysLeft} วัน · เหลือ {x.sessionsLeft} คาบ</div>
          </div>
        )
      },
    },
    {
      key: 'status', label: 'ติดต่อแล้วหรือยัง', defaultWidth: 210, sortValue: (r) => statusRank[statusOf(kind, r)],
      render: (r) => {
        const st = statusOf(kind, r)
        const renewed = st === 'renewed' ? (r as EndingRow).renewedTo : null
        return (
          <div className="min-w-0">
            <Pill tone={STATUS_META[st].tone} size="sm">{STATUS_META[st].label}</Pill>
            {renewed && <div className="mt-1 text-sm line-clamp-2">{renewed.subject} · เริ่ม {thaiDateLabel(renewed.startDate)}</div>}
            {r.followup?.reason && <div className="mt-1 text-sm line-clamp-1">{r.followup.reason}</div>}
            {r.followup?.note && <div className="text-sm text-gray-500 line-clamp-2">{r.followup.note}</div>}
            {r.followup && <div className="text-sm text-gray-500 line-clamp-1">{r.followup.by ? `${r.followup.by} · ` : ''}{dateTimeLabel(r.followup.at)}</div>}
          </div>
        )
      },
    },
    {
      key: 'actions', label: 'จัดการ', align: 'right', alwaysVisible: true, stopPropagation: true, sortable: false, defaultWidth: 160,
      render: (r) => {
        const st = statusOf(kind, r)
        return (
          <RowActions>
            {r.parentPhone && <RowAction icon={Phone} label="โทร" tone="success" href={`tel:${r.parentPhone}`} />}
            {st !== 'renewed' && (
              <RowAction
                icon={PhoneCall}
                label="บันทึกการติดต่อ"
                tone={st === 'pending' ? 'primary' : 'default'}
                onClick={() => setEditing({ kind, row: r })}
              />
            )}
            {kind === 'at_risk' && (
              <RowAction icon={ClipboardCheck} label="ตรวจการเช็คชื่อ" href={`/classes/${(r as AtRiskRow).classId}`} />
            )}
            <RowAction
              kind="view"
              label={kind === 'trial' ? 'ดูการจอง' : 'ดูคลาส'}
              href={kind === 'trial' ? `/trial/${(r as TrialRow).bookingId}` : `/classes/${(r as AtRiskRow | EndingRow).classId}`}
            />
          </RowActions>
        )
      },
    },
  ]

  const switchKind = (k: Kind) => { setKind(k); setStatus('pending'); history.replaceState(null, '', `#${k}`) }

  return (
    <div className="p-4 sm:p-6 text-base relative min-w-0">
      <LoadingOverlay show={loading && !!data} />
      <PageHeader
        title="ติดตามลูกค้า"
        icon={PhoneCall}
        iconColor="text-rose-500"
        description="โทรแล้วกด “บันทึกการติดต่อ” ทุกครั้ง"
        action={
          <Button variant="outline" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> รีเฟรช
          </Button>
        }
      />

      <div className="space-y-6 min-w-0">
        {/* 1) งาน 3 กลุ่ม = แท็บ (ตัวเลข = ยังไม่ได้โทร) */}
        <Tabs value={kind} onValueChange={(v) => switchKind(v as Kind)}>
          <TabsList className="max-w-full overflow-x-auto justify-start">
            {KINDS.map((k) => {
              const s = tally(k, lists[k])
              const Icon = KIND_META[k].icon
              return (
                <TabsTrigger key={k} value={k} className="gap-2 px-4">
                  <Icon className="h-4 w-4" />
                  {KIND_META[k].label}
                  <Tooltip label={`ยังไม่ได้โทร ${s.pending} จาก ${s.total} คน`}>
                    <span><Pill tone={s.pending ? 'red' : 'gray'} size="sm" className="num">{s.pending}</Pill></span>
                  </Tooltip>
                </TabsTrigger>
              )
            })}
          </TabsList>
        </Tabs>

        {/* 2) รายชื่อของงานที่เลือก */}
        <div className="space-y-4 min-w-0">
          <p className="inline-flex items-center text-base text-gray-600">
            {KIND_META[kind].who} → <span className="ml-1 font-medium text-gray-900">{KIND_META[kind].todo}</span>
          </p>
          {kind === 'at_risk' && (
            <Notice tone="amber" icon={ClipboardCheck} title="รายชื่อนี้มาจากการเช็คชื่อ — ต้องเช็คชื่อให้ครบและถูกทุกคาบ" />
          )}

          <StatusFilterTabs
            value={status}
            onChange={(v) => setStatus(v as typeof status)}
            tabs={[
              { value: 'pending', label: 'ยังไม่ติดต่อ', count: t.pending, always: true,
                activeBg: 'bg-red-500', inactiveBg: 'bg-red-50', inactiveLabel: 'text-red-600', inactiveCount: 'text-red-700' },
              { value: 'no_answer', label: 'ติดต่อไม่ได้', count: t.no_answer, always: true,
                activeBg: 'bg-amber-500', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-600', inactiveCount: 'text-amber-700' },
              { value: 'contacted', label: 'ติดต่อแล้ว', count: t.contacted, always: true,
                activeBg: 'bg-green-500', inactiveBg: 'bg-green-50', inactiveLabel: 'text-green-600', inactiveCount: 'text-green-700' },
              ...(kind === 'ending' ? [{ value: 'renewed', label: 'ลงต่อแล้ว', count: t.renewed, always: true,
                activeBg: 'bg-emerald-600', inactiveBg: 'bg-emerald-50', inactiveLabel: 'text-emerald-600', inactiveCount: 'text-emerald-700' }] : []),
              { value: 'all', label: 'ทั้งหมด', count: t.total, always: true, separatorBefore: true,
                activeBg: 'bg-indigo-500', inactiveBg: 'bg-indigo-50', inactiveLabel: 'text-indigo-600', inactiveCount: 'text-indigo-700' },
            ]}
          />

          <div className="flex flex-wrap items-center gap-3">
            <FormSelect
              value={windows[kind]}
              onValueChange={(v) => setWindows((w) => ({ ...w, [kind]: v }))}
              options={WINDOW_OPTIONS[kind]}
              className="w-[240px]"
            />
            <SearchInput value={search} onChange={setSearch} placeholder="ค้นหาเด็ก ผู้ปกครอง เบอร์ หรือคอร์ส" className="w-full sm:w-[360px]" />
          </div>

          <DataTable
            storageKey={`followups-${kind}-v2`}
            fitWidth
            columns={columns}
            data={list}
            getRowId={(r) => refIdOf(kind, r)}
            emptyIcon={KIND_META[kind].icon}
            emptyMessage={status === 'pending' ? 'ไม่มีใครรอโทรในกลุ่มนี้' : 'ไม่มีรายการ'}
            emptyDescription={status === 'pending' ? 'ทุกคนในกลุ่มนี้ได้รับการติดต่อแล้ว' : undefined}
          />
        </div>

        {/* 3) ผู้บริหาร: ยังไม่ติดต่อแยกสาขา */}
        {isAllBranches && byBranch.length > 1 && (
          <Section title="ยังไม่ติดต่อ แยกตามสาขา">
            <DataTable
              storageKey="followups-by-branch"
              columns={branchColumns}
              data={byBranch}
              getRowId={(b) => b.id}
              hideFooter
            />
          </Section>
        )}
      </div>

      <FollowupDialog target={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />
    </div>
  )
}

// ---------- dialog ----------

function FollowupDialog({ target, onClose, onSaved }: {
  target: { kind: Kind; row: AnyRow } | null
  onClose: () => void
  onSaved: () => void
}) {
  const [status, setStatus] = useState<FollowStatus>('contacted')
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const [forKey, setForKey] = useState<string | null>(null)

  const key = target ? `${target.kind}:${refIdOf(target.kind, target.row)}` : null
  if (target && key !== forKey) {
    setForKey(key)
    setStatus(target.row.followup?.status ?? 'contacted')
    setReason(target.row.followup?.reason ?? '')
    setNote('')
  }

  const save = async () => {
    if (!target || busy.current) return
    if (status === 'contacted' && !reason) { toast.error('กรุณาเลือกผลการคุย'); return }
    busy.current = true
    setSaving(true)
    try {
      const res = await authFetch('/api/admin/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: target.kind,
          refId: refIdOf(target.kind, target.row),
          episode: target.row.episode,
          status,
          reason: status === 'contacted' ? reason : null,
          note,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ')
      toast.success('บันทึกแล้ว')
      window.dispatchEvent(new Event('followups-changed'))
      onSaved()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const row = target?.row
  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) { setForKey(null); onClose() } }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>บันทึกการติดต่อ — {row ? nameOf(row) : ''}</DialogTitle>
          <DialogDescription className="text-base">
            {target && KIND_META[target.kind].label} · {row?.subject}
            {row?.parentPhone && <> · <a href={`tel:${row.parentPhone}`} className="num text-blue-600 hover:underline">{row.parentPhone}</a></>}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-base">ผลการติดต่อ</Label>
            <RadioGroup value={status} onValueChange={(v) => setStatus(v as FollowStatus)} className="flex gap-6">
              <label className="flex items-center gap-2 cursor-pointer"><RadioGroupItem value="contacted" /> ติดต่อได้ คุยแล้ว</label>
              <label className="flex items-center gap-2 cursor-pointer"><RadioGroupItem value="no_answer" /> ติดต่อไม่ได้</label>
            </RadioGroup>
          </div>

          {status === 'contacted' && target && (
            <div className="space-y-2">
              <Label className="text-base">ผลการคุย / สาเหตุ</Label>
              <FormSelect value={reason} onValueChange={setReason} options={REASONS[target.kind].map((r) => ({ value: r, label: r }))} placeholder="เลือก" />
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-base">หมายเหตุ</Label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="รายละเอียดที่คุย เช่น จะโทรกลับวันเสาร์ / สนใจคอร์ส Python" rows={3} />
          </div>

          {!!row?.history.length && (
            <div className="space-y-1.5">
              <Label className="text-base">ประวัติการติดต่อ</Label>
              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {row.history.map((h, i) => (
                  <div key={i} className="rounded-md bg-gray-50 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Pill tone={STATUS_META[h.status].tone}>{STATUS_META[h.status].label}</Pill>
                      {h.reason && <span>{h.reason}</span>}
                    </div>
                    {h.note && <div className="text-gray-600 mt-1">{h.note}</div>}
                    <div className="text-gray-500">{h.by ? `${h.by} · ` : ''}{dateTimeLabel(h.at)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>ยกเลิก</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'กำลังบันทึก...' : 'บันทึก'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
