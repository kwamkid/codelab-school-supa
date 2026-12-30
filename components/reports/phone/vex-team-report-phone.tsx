'use client'

// components/reports/phone/vex-team-report-phone.tsx — /reports/vex-team on phones.
// Tap a bar = the students behind it (desktop = hover).

import { BranchBadge } from '@/components/ui/branch-badge'
import { StudentBadge } from '@/components/ui/student-badge'
import { LevelBadge } from '@/components/vex/level-badge'
import { cn } from '@/lib/utils'
import type { Level } from '@/lib/vex/types'
import { ReportBlock, ReportMeter, ReportTiles, share } from './report-blocks'

export interface VexTeamReportData {
  totalTeams: number
  totalKids: number
  byLevel: { level: string; teams: number; kids: number }[]
  byBranch: { branch: string; teams: number; kids: number }[]
  schools: { school: string; count: number; names: string[] }[]
  ages: { age: number; count: number; names: string[] }[]
  courses: { name: string; color: string | null; students: number; names: string[] }[]
}

const people = (n: number) => <><span className="num">{n}</span> คน</>
const kids = (names: string[]) => names.length > 0 && (
  <div className="flex flex-wrap gap-1.5">{names.map((n, i) => <StudentBadge key={`${n}-${i}`} name={n} size="md" />)}</div>
)

export function VexTeamReportPhone({ data, avgAge, loading }: { data: VexTeamReportData; avgAge: string | null; loading: boolean }) {
  const max = (list: number[]) => Math.max(1, ...list)
  const maxSchool = max(data.schools.map((s) => s.count))
  const maxAge = max(data.ages.map((a) => a.count))
  const maxCourse = max(data.courses.map((c) => c.students))
  const groupRow = 'flex items-center justify-between gap-3 py-1.5'

  return (
    <div className={cn('space-y-3', loading && 'opacity-60')}>
      <ReportTiles tiles={[
        { label: 'ทีมทั้งหมด', value: data.totalTeams, tone: 'yellow' },
        { label: 'นักเรียนในทีม', value: data.totalKids, tone: 'blue' },
        { label: 'จำนวนโรงเรียน', value: data.schools.filter((s) => s.school !== 'ไม่ระบุ').length, tone: 'aqua' },
        { label: 'อายุเฉลี่ย', value: avgAge ? <>{avgAge} <span className="font-sans text-base">ปี</span></> : '—', tone: 'violet' },
      ]} />

      {(data.byLevel.length > 0 || data.byBranch.length > 1) && (
        <ReportBlock title="แยกตามระดับและสาขา">
          {data.byLevel.map((lv) => (
            <div key={lv.level} className={groupRow}>
              <LevelBadge level={lv.level as Level} logoHeight={20} className="border-0 bg-transparent px-0 py-0" />
              <span className="shrink-0"><span className="num">{lv.teams}</span> ทีม · {people(lv.kids)}</span>
            </div>
          ))}
          {data.byBranch.length > 1 && (
            <div className="mt-2 border-t border-border pt-2">
              {data.byBranch.map((b) => (
                <div key={b.branch} className={groupRow}>
                  <BranchBadge name={b.branch} />
                  <span className="shrink-0"><span className="num">{b.teams}</span> ทีม · {people(b.kids)}</span>
                </div>
              ))}
            </div>
          )}
        </ReportBlock>
      )}

      {data.totalKids === 0 ? (
        <p className="soft-card soft-card-note">ยังไม่มีนักเรียนในทีม</p>
      ) : (
        <>
          <ReportBlock title="โรงเรียน" note="แตะเพื่อดูชื่อนักเรียน">
            {data.schools.map((s) => (
              <ReportMeter key={s.school} label={s.school} value={people(s.count)} percent={share(s.count, maxSchool)} tone="aqua" detail={kids(s.names)} />
            ))}
          </ReportBlock>
          <ReportBlock title="อายุ">
            {data.ages.length === 0 && <p className="text-muted-foreground">ไม่มีข้อมูลวันเกิด</p>}
            {data.ages.map((a) => (
              <ReportMeter key={a.age} label={<><span className="num">{a.age}</span> ปี</>} value={people(a.count)} percent={share(a.count, maxAge)} tone="violet" detail={kids(a.names)} />
            ))}
          </ReportBlock>
          <ReportBlock title="คอร์สที่เคยเรียน" note="1 คนเรียนได้หลายวิชา">
            {data.courses.length === 0 && <p className="text-muted-foreground">ยังไม่มีประวัติการเรียน</p>}
            {data.courses.map((c) => (
              <ReportMeter key={c.name} label={c.name} value={people(c.students)} percent={share(c.students, maxCourse)} tone="blue" color={c.color} detail={kids(c.names)} />
            ))}
          </ReportBlock>
        </>
      )}
    </div>
  )
}
