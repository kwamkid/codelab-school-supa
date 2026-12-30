'use client'

// ติดตามลูกค้า — งานโทรเชียร์ขาย/รักษาลูกค้า 3 แบบในหน้าเดียว (super_admin + branch_admin)
//   1) ทดลองเรียนแล้วหายไป  — มาทดลองแล้วครอบครัวยังไม่สมัคร
//   2) เด็กเสี่ยงเลิกเรียน   — ไม่ได้มาเรียนติดกันหลายคาบ
//   3) จะจบคอร์ส           — คลาสจบเร็ว ๆ นี้ และยังไม่ได้ลงคอร์สต่อ
// ทุกรายการมีสถานะ ยังไม่ติดต่อ / ติดต่อแล้ว (+ผลการคุย) / ติดต่อไม่ได้ — ด้านบนสรุป "ยังไม่ติดต่อกี่คน"
// (แยกสาขาเมื่อดูทุกสาขา) ให้ CEO ตามงานได้ · แอดมินสาขาเห็นเฉพาะสาขาตัวเอง (API clamp)
// สถานะผูกกับ "รอบ" (episode) — งานรอบใหม่ (ขาดรอบใหม่/ทดลองครั้งใหม่) กลับเป็น "ยังไม่ติดต่อ"
// จอมือถือ (ต่ำกว่า lg) = components/followups/followups-phone.tsx ใช้ข้อมูล/ตัวกรองชุดเดียวกับตารางจอใหญ่
// ข้อมูล: GET /api/admin/followups · บันทึก: POST /api/admin/followups

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ClipboardCheck, Phone, PhoneCall, RefreshCw } from 'lucide-react'
import { useAdminJson } from '@/hooks/useAdminJson'
import { useBranch } from '@/contexts/BranchContext'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { useIsAppShell } from '@/hooks/useMediaQuery'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { FormSelect } from '@/components/ui/form-select'
import { SearchInput } from '@/components/ui/search-input'
import { StatusFilterTabs } from '@/components/ui/status-filter-tabs'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { PageLoading } from '@/components/ui/loading'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { Pill } from '@/components/ui/pill'
import { thaiDateLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Tooltip } from '@/components/ui/tooltip'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Section } from '@/components/ui/section'
import { Notice } from '@/components/ui/notice'
import { ParentInfo, StudentInfo } from '@/components/ui/person-info'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { RowActions, RowAction } from '@/components/ui/row-actions'
import { FollowupDialog } from '@/components/followups/followup-dialog'
import { FollowupsPhone } from '@/components/followups/followups-phone'
import {
  KINDS, KIND_META, STATUS_META, WINDOW_OPTIONS, dateTimeLabel, nameOf, refIdOf, rowKey, statusOf, tally,
  type AnyRow, type AtRiskRow, type BranchTally, type Data, type EndingRow, type Kind, type RowStatus, type TrialRow,
} from '@/components/followups/model'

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
  const isPhone = useIsAppShell()
  const [kind, setKind] = useState<Kind>('trial')
  const [status, setStatus] = useState<RowStatus | 'all'>('pending')
  const [search, setSearch] = useState('')
  const [windows, setWindows] = useState<Record<Kind, string>>({ trial: '120', at_risk: '2', ending: '30' })
  const [editing, setEditing] = useState<{ kind: Kind; row: AnyRow } | null>(null)
  const saved = useRef(new Set<string>()) // saved this visit — "next person" must skip them while the list reloads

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
    const map = new Map<string, BranchTally>()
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

  const branchColumns: DataTableColumn<BranchTally>[] = [
    { key: 'name', label: 'สาขา', alwaysVisible: true, defaultWidth: 180, sortValue: (b) => b.name,
      render: (b) => <BranchBadge branchId={b.id} name={b.name} /> },
    ...KINDS.map((k): DataTableColumn<BranchTally> => ({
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

  // phone sheet "บันทึก แล้วไปคนถัดไป": the next person below this one who still waits for a call (else from the top)
  const nextOf = (row: AnyRow): AnyRow | null => {
    const at = list.findIndex((r) => refIdOf(kind, r) === refIdOf(kind, row))
    return [...list.slice(at + 1), ...list.slice(0, Math.max(at, 0))]
      .find((r) => statusOf(kind, r) === 'pending' && !saved.current.has(rowKey(kind, r))) ?? null
  }

  const dialog = (
    <FollowupDialog
      target={editing}
      next={isPhone && editing ? nextOf(editing.row) : null}
      onClose={() => setEditing(null)}
      onSaved={(next) => {
        if (editing) saved.current.add(rowKey(editing.kind, editing.row))
        setEditing(editing && next ? { kind: editing.kind, row: next } : null)
        reload()
      }}
    />
  )

  if (isPhone) {
    return (
      <>
        <FollowupsPhone
          kind={kind}
          onKind={switchKind}
          lists={lists}
          rows={list}
          counts={t}
          status={status}
          onStatus={setStatus}
          search={search}
          onSearch={setSearch}
          windowValue={windows[kind]}
          onWindow={(v) => setWindows((w) => ({ ...w, [kind]: v }))}
          showBranch={isAllBranches}
          byBranch={isAllBranches && byBranch.length > 1 ? byBranch : null}
          loading={loading}
          failed={!data}
          onRetry={reload}
          onRecord={(row) => setEditing({ kind, row })}
        />
        {dialog}
      </>
    )
  }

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

      {dialog}
    </div>
  )
}
