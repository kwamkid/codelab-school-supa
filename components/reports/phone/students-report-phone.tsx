'use client'

// components/reports/phone/students-report-phone.tsx — /reports/students on phones. Data and filters stay in the page.

import { useState } from 'react'
import { Download, Settings2 } from 'lucide-react'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/search-input'
import { cn } from '@/lib/utils'
import { ReportBlock, ReportLoading, ReportMeter, ReportMore, ReportTiles, share } from './report-blocks'

export interface SchoolWithBranch {
  displayName: string
  count: number
  variants: string[]
  byBranch: Record<string, number>
}

export interface StudentStats {
  total: number
  active: number
  inactive: number
  byGender: { male: number; female: number }
  byGradeLevel: Array<{ gradeLevel: string; category: string; count: number }>
  bySchool: SchoolWithBranch[]
  byBranch: Array<{ branchId: string; branchName: string; count: number }>
  noSchool: number
  noGrade: number
}

const STATUS = [
  { value: 'all', label: 'ทั้งหมด' },
  { value: 'active', label: 'กำลังเรียน' },
  { value: 'inactive', label: 'ไม่ได้เรียน' },
]
const PAGE = 15

const count = (n: number) => <span className="num">{n.toLocaleString('th-TH')}</span>

export function StudentsReportPhone({ loading, stats, status, onStatus, allBranches, schools, search, onSearch, onExport, onManage }: {
  loading: boolean
  stats: StudentStats | null
  status: string
  onStatus: (status: string) => void
  allBranches: boolean
  /** matches of `search`, biggest first */
  schools: SchoolWithBranch[]
  search: string
  onSearch: (search: string) => void
  onExport: () => void
  /** super admin only */
  onManage?: () => void
}) {
  const [shown, setShown] = useState(PAGE)
  const branches = [...(stats?.byBranch ?? [])].sort((a, b) => b.count - a.count)
  const maxGrade = Math.max(1, ...(stats?.byGradeLevel.map((g) => g.count) ?? []))
  const maxSchool = Math.max(1, ...(stats?.bySchool.map((s) => s.count) ?? []))

  return (
    <div className="space-y-3">
      <div className="app-chips" role="group" aria-label="สถานะนักเรียน">
        {STATUS.map((s) => (
          <button key={s.value} type="button" aria-pressed={s.value === status} onClick={() => onStatus(s.value)} className="app-chip m-pressable">{s.label}</button>
        ))}
      </div>

      {!stats ? (loading && <ReportLoading />) : (
        <div className={cn('space-y-3', loading && 'opacity-60')}>
          <ReportTiles tiles={[
            { label: 'นักเรียนทั้งหมด', value: count(stats.total), sub: 'คน', tone: 'violet' },
            { label: 'กำลังเรียน', value: count(stats.active), sub: `${share(stats.active, stats.total)}%`, tone: 'green' },
            { label: 'ชาย', value: count(stats.byGender.male), sub: `${share(stats.byGender.male, stats.total)}%`, tone: 'blue' },
            { label: 'หญิง', value: count(stats.byGender.female), sub: `${share(stats.byGender.female, stats.total)}%`, tone: 'magenta' },
          ]} />

          {allBranches && branches.length > 0 && (
            <ReportBlock title="แยกตามสาขา">
              {branches.map((b) => (
                <ReportMeter key={b.branchId} label={<BranchBadge branchId={b.branchId} name={b.branchName} />} value={count(b.count)} percent={share(b.count, branches[0].count)} tone="violet" />
              ))}
            </ReportBlock>
          )}

          <ReportBlock title="แยกตามชั้นเรียน" note={stats.noGrade > 0 && `ไม่ระบุชั้นเรียน ${stats.noGrade.toLocaleString('th-TH')} คน`}>
            {stats.byGradeLevel.length === 0 && <p className="py-2 text-center text-muted-foreground">ไม่มีข้อมูลชั้นเรียน</p>}
            {stats.byGradeLevel.map((g, i) => (
              <div key={g.gradeLevel}>
                {g.category !== stats.byGradeLevel[i - 1]?.category && <p className={cn('text-sm font-medium text-muted-foreground', i > 0 && 'mt-3')}>{g.category}</p>}
                <ReportMeter label={g.gradeLevel} value={count(g.count)} percent={share(g.count, maxGrade)} tone="blue" />
              </div>
            ))}
          </ReportBlock>

          <ReportBlock
            title={<>โรงเรียน <span className="num font-normal text-muted-foreground">({schools.length.toLocaleString('th-TH')})</span></>}
            note={<>{allBranches && 'แตะโรงเรียนเพื่อดูแยกสาขา'}{stats.noSchool > 0 && `${allBranches ? ' · ' : ''}ไม่ระบุโรงเรียน ${stats.noSchool.toLocaleString('th-TH')} คน`}</>}
          >
            <SearchInput value={search} onChange={(q) => { onSearch(q); setShown(PAGE) }} placeholder="ค้นหาโรงเรียน" className="mb-2" />
            {schools.length === 0 && <p className="py-4 text-center text-muted-foreground">ไม่พบโรงเรียน</p>}
            {schools.slice(0, shown).map((s) => (
              <ReportMeter
                key={s.displayName}
                label={s.displayName}
                value={count(s.count)}
                percent={share(s.count, maxSchool)}
                tone="green"
                detail={allBranches ? (
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {Object.entries(s.byBranch).sort((a, b) => b[1] - a[1]).map(([name, n]) => (
                      <span key={name} className="inline-flex items-center gap-1.5"><BranchBadge name={name} size="sm" />{count(n)}</span>
                    ))}
                  </div>
                ) : undefined}
              />
            ))}
            <div className="mt-2 space-y-2">
              <ReportMore shown={Math.min(shown, schools.length)} total={schools.length} onMore={() => setShown((n) => n + 30)} />
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={onExport} disabled={schools.length === 0}><Download className="mr-2 size-5" />CSV</Button>
                {onManage && <Button variant="outline" className="flex-1" onClick={onManage}><Settings2 className="mr-2 size-5" />จัดการชื่อ</Button>}
              </div>
            </div>
          </ReportBlock>
        </div>
      )}
    </div>
  )
}
