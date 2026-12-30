'use client'

// รายการวันสำคัญและแคมป์ทั้งปี (/marketing/plans) — data: lib/marketing/special-days.ts
// Row with a full plan opens it; the rest say "ยังไม่ได้ทำ".

import { useRouter } from 'next/navigation'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Pill } from '@/components/ui/pill'
import { Section } from '@/components/ui/section'
import { PlanHeader } from '@/components/marketing/plan-header'
import { thaiDateLabel, thaiDateRangeLabel, thaiWeekdayDateLabel } from '@/lib/format'
import { AUDIENCE, CAMP_HOURS, CAMPS, SPECIAL_DAYS, type Audience, type Camp, type SpecialDay } from '@/lib/marketing/special-days'

const AudiencePill = ({ value }: { value: Audience }) => <Pill tone={AUDIENCE[value].tone}>{AUDIENCE[value].label}</Pill>
const Status = ({ done }: { done: boolean }) => <Pill tone={done ? 'green' : 'gray'}>{done ? 'มีแผนแล้ว' : 'ยังไม่ได้ทำ'}</Pill>
const last = (c: Camp) => c.weeks[c.weeks.length - 1].end

const CAMP_COLUMNS: DataTableColumn<Camp>[] = [
  { key: 'name', label: 'แคมป์', alwaysVisible: true, defaultWidth: 190, sortValue: (c) => c.weeks[0].start, render: (c) => (
    <div className="space-y-1">
      <div className="text-base font-semibold">{c.name}</div>
      <div>{thaiDateRangeLabel(c.weeks[0].start, last(c))}</div>
    </div>
  ) },
  { key: 'audience', label: 'กลุ่ม', defaultWidth: 130, sortable: false, render: (c) => <AudiencePill value={c.audience} /> },
  { key: 'weeks', label: 'รอบที่ร่างไว้', defaultWidth: 300, sortable: false, render: (c) => (
    <div className="flex flex-wrap gap-1.5">{c.weeks.map((w) => <Pill key={w.start} tone="orange">{thaiDateRangeLabel(w.start, w.end, { year: false })}</Pill>)}</div>
  ) },
  { key: 'note', label: 'ช่วงปิดเทอมและข้อควรรู้', defaultWidth: 340, sortable: false, render: (c) => (
    <div className="space-y-1 whitespace-normal"><div className="font-semibold">{c.breakText}</div><div>{c.note}</div></div>
  ) },
  { key: 'prepare', label: 'ควรเริ่มทำ', defaultWidth: 110, sortValue: (c) => c.prepare, render: (c) => thaiDateLabel(c.prepare) },
  { key: 'status', label: 'สถานะ', defaultWidth: 120, sortable: false, render: (c) => <Status done={!!c.planSlug} /> },
]

const DAY_COLUMNS: DataTableColumn<SpecialDay>[] = [
  { key: 'date', label: 'วันที่', alwaysVisible: true, defaultWidth: 140, sortValue: (d) => d.date, render: (d) => `${thaiWeekdayDateLabel(d.date)} ${thaiDateLabel(d.date).split(' ').pop()}` },
  { key: 'name', label: 'วันสำคัญ', alwaysVisible: true, defaultWidth: 200, sortable: false, render: (d) => <span className="text-base font-semibold">{d.name}</span> },
  { key: 'audience', label: 'กลุ่ม', defaultWidth: 130, sortable: false, render: (d) => <AudiencePill value={d.audience} /> },
  { key: 'idea', label: 'ไอเดียร่าง', defaultWidth: 400, sortable: false, render: (d) => <span className="whitespace-normal">{d.idea}</span> },
  { key: 'prepare', label: 'ควรเริ่มทำ', defaultWidth: 110, sortValue: (d) => d.prepare, render: (d) => thaiDateLabel(d.prepare) },
  { key: 'status', label: 'สถานะ', defaultWidth: 120, sortable: false, render: (d) => <Status done={!!d.planSlug} /> },
]

export function PlanList() {
  const router = useRouter()
  const open = (r: { planSlug?: string }) => { if (r.planSlug) router.push(`/marketing/plans/${r.planSlug}`) }
  const rowClass = (r: { planSlug?: string }) => (r.planSlug ? '' : 'cursor-default')
  return (
    <div className="space-y-8">
      <PlanHeader />
      <Section title="แคมป์ช่วงปิดเทอม" count={CAMPS.length} description={`วันที่เป็นร่าง ยังไม่เปิดรับสมัคร · ${CAMP_HOURS}`}>
        <DataTable<Camp> storageKey="marketing-camps" columns={CAMP_COLUMNS} data={CAMPS} getRowId={(c) => c.key} onRowClick={open} rowClassName={rowClass} hideFooter />
      </Section>
      <Section title="วันสำคัญของเด็กและพ่อแม่" count={SPECIAL_DAYS.length} description="กดแถวที่มีแผนแล้วเพื่อเปิดดูแผนเต็ม">
        <DataTable<SpecialDay> storageKey="marketing-special-days" columns={DAY_COLUMNS} data={SPECIAL_DAYS} getRowId={(d) => d.key} onRowClick={open} rowClassName={rowClass} hideFooter />
      </Section>
    </div>
  )
}
