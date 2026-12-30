'use client'

// components/followups/followups-phone.tsx — /followups below lg (phone app shell):
// 3 jobs → how far we are → status chips → one card per person with a call button.
// Filters and data live in the page (same as the desktop table); nothing is fetched here.

import { useState } from 'react'
import Link from 'next/link'
import { ChevronRight, ClipboardCheck, Pencil } from 'lucide-react'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { FormSelect } from '@/components/ui/form-select'
import { Notice } from '@/components/ui/notice'
import { Pill } from '@/components/ui/pill'
import { Progress } from '@/components/ui/progress'
import { SearchInput } from '@/components/ui/search-input'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { CallButton, FollowupAvatar } from '@/components/followups/parts'
import {
  KINDS, KIND_META, STATUS_META, WINDOW_OPTIONS, dateTimeLabel, detailHref, nameOf, rowKey, statusOf, tally, whenLabel,
  type AnyRow, type AtRiskRow, type BranchTally, type EndingRow, type Kind, type RowStatus, type TrialRow,
} from '@/components/followups/model'
import { thaiDateLabel } from '@/lib/format'
import { cn } from '@/lib/utils'

const SHORT: Record<Kind, string> = { trial: 'ทดลองแล้วหาย', at_risk: 'เสี่ยงเลิก', ending: 'จะจบคอร์ส' }
const PAGE = 20

export function FollowupsPhone({
  kind, onKind, lists, rows, counts, status, onStatus, search, onSearch, windowValue, onWindow,
  showBranch, byBranch, loading, failed, onRetry, onRecord,
}: {
  kind: Kind
  onKind: (k: Kind) => void
  /** every row of the 3 jobs, unfiltered */
  lists: Record<Kind, AnyRow[]>
  /** rows of this job after search + status */
  rows: AnyRow[]
  /** per status, after search */
  counts: ReturnType<typeof tally>
  status: RowStatus | 'all'
  onStatus: (s: RowStatus | 'all') => void
  search: string
  onSearch: (s: string) => void
  windowValue: string
  onWindow: (v: string) => void
  showBranch: boolean
  /** null = one branch only, no split */
  byBranch: BranchTally[] | null
  loading: boolean
  failed: boolean
  onRetry: () => void
  onRecord: (row: AnyRow) => void
}) {
  const [branchOpen, setBranchOpen] = useState(false)
  const meta = KIND_META[kind]

  if (failed) {
    return <div className="soft-card"><EmptyState icon={meta.icon} title="โหลดรายชื่อไม่สำเร็จ" action={<Button variant="outline" onClick={onRetry} disabled={loading}>ลองใหม่</Button>} /></div>
  }

  // whoever already signed up again needs no call → not part of "called x of y"
  const all = tally(kind, lists[kind])
  const called = all.contacted + all.no_answer
  const need = all.total - all.renewed
  const statuses: (RowStatus | 'all')[] = ['pending', 'no_answer', 'contacted', ...(kind === 'ending' ? ['renewed' as const] : []), 'all']

  return (
    <div className="min-w-0 space-y-4 text-base">
      <div role="tablist" aria-label="งานโทรตาม" className="follow-tabs">
        {KINDS.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={k === kind} onClick={() => onKind(k)} className="follow-tab m-pressable press-flat">
            <span className="follow-tab-count">{tally(k, lists[k]).pending}</span>
            {SHORT[k]}
          </button>
        ))}
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="num shrink-0 font-semibold">โทรแล้ว {called} จาก {need} คน</span>
          <FormSelect
            value={windowValue}
            onValueChange={onWindow}
            options={WINDOW_OPTIONS[kind]}
            className="w-auto min-w-0 justify-end border-0 px-0 text-muted-foreground shadow-none dark:bg-transparent"
          />
        </div>
        <Progress value={need ? (called / need) * 100 : 0} aria-label="โทรแล้ว" className="h-2 bg-foreground/10 [&>div]:bg-green-600" />
        <p className="text-muted-foreground">{meta.who} → <span className="font-medium text-foreground">{meta.todo}</span></p>
      </section>

      {kind === 'at_risk' && (
        <Notice tone="amber" icon={ClipboardCheck} title="รายชื่อนี้มาจากการเช็คชื่อ — ต้องเช็คชื่อให้ครบและถูกทุกคาบ" />
      )}

      {byBranch && (
        <div className="soft-card">
          <button type="button" onClick={() => setBranchOpen(true)} className="soft-row m-pressable press-flat">
            <span className="min-w-0 flex-1 font-medium">ยังไม่ติดต่อ แยกตามสาขา</span>
            <ChevronRight className="soft-row-chevron" />
          </button>
        </div>
      )}

      <SearchInput value={search} onChange={onSearch} placeholder="ค้นหาเด็ก ผู้ปกครอง เบอร์ หรือคอร์ส" className="app-search" />

      <div role="group" aria-label="สถานะการติดต่อ" className="app-chips">
        {statuses.map((s) => (
          <button key={s} type="button" aria-pressed={s === status} onClick={() => onStatus(s)} className="app-chip m-pressable">
            {s === 'all' ? 'ทั้งหมด' : STATUS_META[s].label}
            <span className="num opacity-80">{s === 'all' ? counts.total : counts[s]}</span>
          </button>
        ))}
      </div>

      <PeopleCards key={`${kind}-${status}`} {...{ kind, rows, status, search, showBranch, loading, onRecord }} />

      {byBranch && (
        <Dialog open={branchOpen} onOpenChange={setBranchOpen}>
          <DialogContent>
            <DialogHeader className="text-left">
              <DialogTitle>ยังไม่ติดต่อ แยกตามสาขา</DialogTitle>
              <DialogDescription className="text-base">ยังไม่ติดต่อ / ทั้งหมด (คน)</DialogDescription>
            </DialogHeader>
            <div>
              {byBranch.map((b) => (
                <div key={b.id} className="follow-branch">
                  <BranchBadge branchId={b.id} name={b.name} />
                  <dl className="grid grid-cols-3 gap-2">
                    {KINDS.map((k) => (
                      <div key={k} className="min-w-0">
                        <dt className="text-sm text-muted-foreground">{SHORT[k]}</dt>
                        <dd className="num text-lg"><span className={cn(b[k].pending && 'font-semibold text-red-600')}>{b[k].pending}</span> / {b[k].total}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

function PeopleCards({ kind, rows, status, search, showBranch, loading, onRecord }: {
  kind: Kind; rows: AnyRow[]; status: RowStatus | 'all'; search: string
  showBranch: boolean; loading: boolean; onRecord: (row: AnyRow) => void
}) {
  const [shown, setShown] = useState(PAGE)
  if (!rows.length) {
    // "everyone has been called" is only true when nothing is filtered out by the search box
    const done = status === 'pending' && !search.trim()
    return (
      <div className="soft-card">
        <EmptyState
          icon={KIND_META[kind].icon}
          title={done ? 'ไม่มีใครรอโทรในกลุ่มนี้' : 'ไม่มีรายการ'}
          description={done ? 'ทุกคนในกลุ่มนี้ได้รับการติดต่อแล้ว' : undefined}
        />
      </div>
    )
  }
  return (
    <div className={cn('space-y-3 transition-opacity', loading && 'opacity-60')}>
      <div className="grid gap-3 md:grid-cols-2">
        {rows.slice(0, shown).map((r) => (
          <PersonCard key={rowKey(kind, r)} kind={kind} row={r} showBranch={showBranch} onRecord={() => onRecord(r)} />
        ))}
      </div>
      {rows.length > shown && (
        <Button variant="outline" className="w-full" onClick={() => setShown((n) => n + PAGE)}>
          ดูเพิ่ม (เหลือ {rows.length - shown} คน)
        </Button>
      )}
    </div>
  )
}

/** the facts of the desktop "เมื่อไหร่" column, minus what the first pill already says */
function details(kind: Kind, r: AnyRow): string[] {
  const teacher = r.teacher ? `ครู${r.teacher}` : null
  let parts: (string | null)[]
  if (kind === 'trial') {
    const x = r as TrialRow
    parts = [thaiDateLabel(x.trialDate), x.trialCount > 1 ? `มา ${x.trialCount} ครั้ง` : null, teacher]
  } else if (kind === 'at_risk') {
    const x = r as AtRiskRow
    parts = [
      x.absent ? `ขาด ${x.absent}` : null, x.excused ? `ลา/ป่วย ${x.excused}` : null,
      x.lastPresent ? `มาล่าสุด ${thaiDateLabel(x.lastPresent)}` : 'ยังไม่เคยมา', teacher, x.classCode,
    ]
  } else {
    const x = r as EndingRow
    parts = [`จบ ${thaiDateLabel(x.endDate)}`, `เหลือ ${x.sessionsLeft} คาบ`, teacher, x.classCode]
  }
  return parts.filter((p): p is string => !!p)
}

function PersonCard({ kind, row: r, showBranch, onRecord }: { kind: Kind; row: AnyRow; showBranch: boolean; onRecord: () => void }) {
  const st = statusOf(kind, r)
  const nick = nameOf(r)
  const parent = r.parentName?.trim() || 'ไม่ระบุชื่อผู้ปกครอง'
  const strong = kind === 'at_risk' ? (r as AtRiskRow).streak >= 3 : false
  const trial = kind === 'trial' ? (r as TrialRow) : null
  const renewed = st === 'renewed' ? (r as EndingRow).renewedTo : null

  return (
    <article className="soft-card follow-card">
      <div className="flex items-center gap-3">
        <FollowupAvatar row={r} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold leading-snug">
            {nick}{nick !== r.studentName && <span className="text-base font-normal text-muted-foreground"> ({r.studentName})</span>}
          </h2>
          {r.parentId
            ? <Link href={`/parents/${r.parentId}`} className="block truncate text-muted-foreground underline-offset-4 hover:underline">{parent}</Link>
            : <div className="truncate text-muted-foreground">{parent}</div>}
          <div className="num text-muted-foreground">{r.parentPhone || 'ไม่มีเบอร์โทร'}</div>
        </div>
        {r.parentPhone && <CallButton phone={r.parentPhone} name={nick} />}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Pill tone={strong ? 'red' : 'amber'} size="sm">{whenLabel(kind, r)}</Pill>
        <SubjectBadge name={r.subject} color={r.subjectColor} size="sm" />
        {trial?.existingCustomer && <Pill tone="indigo" size="sm">ลูกค้าเก่า</Pill>}
        {showBranch && r.branchName && <BranchBadge branchId={r.branchId} name={r.branchName} size="sm" />}
      </div>

      <div className="break-words text-muted-foreground">{details(kind, r).join(' · ')}</div>
      {trial?.feedback && <p className="line-clamp-3 break-words">บันทึกหลังทดลอง: {trial.feedback}</p>}

      {(st !== 'pending' || r.followup) && (
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone={STATUS_META[st].tone} size="sm">{STATUS_META[st].label}</Pill>
            {r.followup?.reason && <span className="font-medium">{r.followup.reason}</span>}
          </div>
          {renewed && <div>{renewed.subject} · เริ่ม {thaiDateLabel(renewed.startDate)}</div>}
          {r.followup?.note && <p className="line-clamp-3 break-words">{r.followup.note}</p>}
          {r.followup && <div className="text-sm text-muted-foreground">{r.followup.by ? `${r.followup.by} · ` : ''}{dateTimeLabel(r.followup.at)}</div>}
        </div>
      )}

      <div className="flex gap-2">
        {st !== 'renewed' && (
          <button type="button" onClick={onRecord} data-tone="slate" className="tone-btn m-pressable press-flat flex-1 gap-2">
            <Pencil className="size-5" />บันทึกผล
          </button>
        )}
        <Link href={detailHref(kind, r)} className={cn('follow-link m-pressable', st === 'renewed' && 'flex-1')}>
          {kind === 'trial' ? 'ดูการจอง' : kind === 'at_risk' ? 'ตรวจการเช็คชื่อ' : 'ดูคลาส'}
        </Link>
      </div>
    </article>
  )
}
