'use client'

// สรุปผลย้อนหลัง (super_admin · ลิงก์ตรงเท่านั้น ไม่มีในเมนู) — ยอดขายรายเดือนแยกสาขา +
// ครูเช็คชื่อ / Teacher Feedback รายเดือนและรายครู
// ข้อมูลจาก /api/admin/reports/summary (ใช้ RPC ตัวเดียวกับรายงานผู้บริหาร + รายงานครูรายเดือน ตัวเลขจึงตรงกัน)

import { useCallback, useMemo, useState } from 'react'
import {
  Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis,
} from 'recharts'
import { Banknote, CalendarCheck, ClipboardList, MessageSquare, RefreshCw, TestTube, UserPlus, UserX } from 'lucide-react'
import { useAdminJson } from '@/hooks/useAdminJson'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { FormSelect } from '@/components/ui/form-select'
import type { DataTableColumn } from '@/components/ui/data-table'
import { PageLoading } from '@/components/ui/loading'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { StickyBar } from '@/components/ui/sticky-bar'
import { KpiCard } from '@/components/ui/kpi-card'
import { ChartCard } from '@/components/ui/chart-card'
import { RateBadge, rateColumn } from '@/components/ui/rate-cell'
import { Pill } from '@/components/ui/pill'
import { ReportTable } from '@/components/reports/report-phone'
import { formatBaht, formatCompact, formatNumber, percentText, thaiDateLabel, thaiMonthLabel } from '@/lib/format'
import { CHART_COLORS, branchColor, chartAxisTick, chartGridProps, chartLegendStyle } from '@/lib/chart-theme'
import { cn } from '@/lib/utils'

// ---------- types ----------

interface BranchInfo { id: string; name: string }
interface SalesRow {
  month: string; branchId: string; sales: number; cash: number; unpaid: number; enrollments: number
  newFamilies: number; trialBookings: number; trialAttended: number
}
interface TeacherRow {
  id: string; name: string; fullName: string; isActive: boolean
  sessions: number; checked: number; selfChecked: number; fbSessions: number; fbStudents: number
  photoSessions: number; attended: number; makeupTotal: number; makeupChecked: number
}
interface TeacherTotals {
  sessions: number; checked: number; selfChecked: number; otherChecked: number; unknownChecked: number
  fbSessions: number; fbStudents: number; photoSessions: number; attended: number; noFbTeachers: number; teachers: number
}
interface TeacherMonth { month: string; partial: boolean; cutoff: string; totals: TeacherTotals; teachers: TeacherRow[] }
interface SummaryData {
  generatedAt: string
  today: string
  months: string[]
  branches: BranchInfo[]
  monthly: SalesRow[]
  familiesAll: { month: string; newFamilies: number }[]
  newFamiliesInRange: number
  teacherMonths: TeacherMonth[]
}

const RANGE_OPTIONS = [
  { value: '3', label: 'ย้อนหลัง 3 เดือน + เดือนนี้' },
  { value: '6', label: 'ย้อนหลัง 6 เดือน + เดือนนี้' },
  { value: '12', label: 'ย้อนหลัง 12 เดือน + เดือนนี้' },
]
const ALL = 'all'
const n = (v: unknown) => Number(v) || 0

// ---------- page ----------

export default function SummaryPage() {
  return (
    <RoleGate roles={['super_admin']}>
      <Summary />
    </RoleGate>
  )
}

function Summary() {
  usePageRefresh()
  const [range, setRange] = useState('3')
  const [teacherMonth, setTeacherMonth] = useState(ALL)
  const { data, loading, reload } = useAdminJson<SummaryData>(`/api/admin/reports/summary?months=${range}`)

  const branches = useMemo(() => data?.branches ?? [], [data])
  const branchIds = useMemo(() => branches.map((b) => b.id), [branches])
  const colorOf = useCallback((id: string) => branchColor(branchIds, id), [branchIds])
  const curMonth = data?.today.slice(0, 7) ?? ''
  const monthLabel = useCallback((m: string) => thaiMonthLabel(m) + (m === curMonth ? '*' : ''), [curMonth])

  // ---- sales per month (all branches + per-branch columns) ----
  const sales = useMemo(() => {
    if (!data) return []
    const fam = new Map(data.familiesAll.map((f) => [f.month, n(f.newFamilies)]))
    return data.months.map((m) => {
      const rows = data.monthly.filter((r) => r.month === m)
      const row: Record<string, number | string> = {
        month: m, label: monthLabel(m),
        sales: 0, cash: 0, unpaid: 0, enrollments: 0, trialBookings: 0, trialAttended: 0,
        newFamilies: fam.get(m) ?? 0,
      }
      for (const r of rows) {
        for (const k of ['sales', 'cash', 'unpaid', 'enrollments', 'trialBookings', 'trialAttended'] as const) {
          row[k] = n(row[k]) + n(r[k])
        }
        row[`sales_${r.branchId}`] = n(r.sales)
      }
      return row
    })
  }, [data, monthLabel])

  const salesTotal = useMemo(() => {
    const t = { sales: 0, cash: 0, unpaid: 0, enrollments: 0, trialBookings: 0, trialAttended: 0 }
    for (const r of sales) for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += n(r[k])
    return t
  }, [sales])

  // ---- teacher check-in / feedback per month ----
  const teach = useMemo(() => (data?.teacherMonths ?? []).map((tm) => ({
    month: tm.month, label: monthLabel(tm.month), ...tm.totals,
    noFb: n(tm.totals.noFbTeachers),
  })), [data, monthLabel])

  const teachTotal = useMemo(() => {
    const t = { sessions: 0, checked: 0, selfChecked: 0, fbSessions: 0, fbStudents: 0, photoSessions: 0 }
    for (const r of teach) for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += n(r[k])
    return t
  }, [teach])

  // ---- per teacher (whole range or one month) ----
  const teachers = useMemo(() => {
    const src = (data?.teacherMonths ?? []).filter((tm) => teacherMonth === ALL || tm.month === teacherMonth)
    const map = new Map<string, TeacherRow>()
    for (const tm of src) {
      for (const t of tm.teachers) {
        const cur = map.get(t.id)
        if (!cur) { map.set(t.id, { ...t }); continue }
        for (const k of ['sessions', 'checked', 'selfChecked', 'fbSessions', 'fbStudents', 'photoSessions', 'attended', 'makeupTotal', 'makeupChecked'] as const) {
          cur[k] += n(t[k])
        }
      }
    }
    return Array.from(map.values()).filter((t) => t.sessions > 0 || t.makeupTotal > 0).sort((a, b) => b.sessions - a.sessions)
  }, [data, teacherMonth])

  const noFbTeachersRange = teachers.filter((t) => t.sessions > 0 && t.fbSessions === 0).length

  if (loading && !data) return <PageLoading />

  const generatedAt = data
    ? new Date(data.generatedAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })
    : ''
  const rangeText = data ? `${thaiMonthLabel(data.months[0])} – ${thaiMonthLabel(data.months[data.months.length - 1])}` : ''
  const monthOptions = [
    { value: ALL, label: `ทั้งช่วง (${rangeText})` },
    ...(data?.months ?? []).map((m) => ({ value: m, label: thaiMonthLabel(m) + (m === curMonth ? ' (ถึงวันนี้)' : '') })),
  ]

  // ---- table columns ----
  type SalesTableRow = (typeof sales)[number]
  const salesColumns: DataTableColumn<SalesTableRow>[] = [
    { key: 'label', label: 'เดือน', defaultWidth: 110, alwaysVisible: true, sortValue: (r) => String(r.month), render: (r) => <span className="font-medium whitespace-nowrap">{r.label}</span> },
    ...branches.map((b): DataTableColumn<SalesTableRow> => ({
      key: `sales_${b.id}`, label: b.name, align: 'right', defaultWidth: 120,
      sortValue: (r) => n(r[`sales_${b.id}`]),
      render: (r) => <span className="num">{formatBaht(r[`sales_${b.id}`])}</span>,
    })),
    { key: 'sales', label: 'ยอดขายรวม', align: 'right', defaultWidth: 130, sortValue: (r) => n(r.sales), render: (r) => <span className="num font-semibold">{formatBaht(r.sales)}</span> },
    { key: 'cash', label: 'รับเงินจริง', align: 'right', defaultWidth: 120, sortValue: (r) => n(r.cash), render: (r) => <span className="num">{formatBaht(r.cash)}</span> },
    { key: 'unpaid', label: 'ค้างชำระ', align: 'right', defaultWidth: 120, sortValue: (r) => n(r.unpaid), render: (r) => <span className={cn('num', n(r.unpaid) > 0 && 'text-orange-600')}>{formatBaht(r.unpaid)}</span> },
    { key: 'enrollments', label: 'ลงทะเบียน', align: 'right', defaultWidth: 100, sortValue: (r) => n(r.enrollments), render: (r) => <span className="num">{formatNumber(r.enrollments)}</span> },
    { key: 'newFamilies', label: 'ครอบครัวใหม่', align: 'right', defaultWidth: 110, sortValue: (r) => n(r.newFamilies), render: (r) => <span className="num">{formatNumber(r.newFamilies)}</span> },
    { key: 'trial', label: 'ทดลอง จอง → มา', align: 'right', defaultWidth: 140, sortValue: (r) => n(r.trialBookings), render: (r) => <span className="num whitespace-nowrap">{formatNumber(r.trialBookings)} → {formatNumber(r.trialAttended)}</span> },
  ]


  type TeachTableRow = (typeof teach)[number]
  const teachColumns: DataTableColumn<TeachTableRow>[] = [
    { key: 'label', label: 'เดือน', defaultWidth: 110, alwaysVisible: true, sortValue: (r) => r.month, render: (r) => <span className="font-medium whitespace-nowrap">{r.label}</span> },
    { key: 'sessions', label: 'คาบที่สอน', align: 'right', defaultWidth: 100, render: (r) => <span className="num">{formatNumber(r.sessions)}</span> },
    { key: 'checked', label: 'เช็คชื่อแล้ว', align: 'right', defaultWidth: 100, render: (r) => <span className="num">{formatNumber(r.checked)}</span> },
    rateColumn<TeachTableRow>('checkedRate', '% เช็ค', (r) => [n(r.checked), n(r.sessions)], { defaultWidth: 110 }),
    { key: 'selfChecked', label: 'ครูเช็คเอง', align: 'right', defaultWidth: 100, render: (r) => <span className="num">{formatNumber(r.selfChecked)}</span> },
    rateColumn<TeachTableRow>('selfRate', '% ครูเช็คเอง', (r) => [n(r.selfChecked), n(r.sessions)], { defaultWidth: 110 }),
    { key: 'fbSessions', label: 'คาบมี Feedback', align: 'right', defaultWidth: 120, render: (r) => <span className="num">{formatNumber(r.fbSessions)}</span> },
    rateColumn<TeachTableRow>('fbRate', '% Feedback', (r) => [n(r.fbSessions), n(r.sessions)], { defaultWidth: 110 }),
    { key: 'photoSessions', label: 'มีรูป', align: 'right', defaultWidth: 80, render: (r) => <span className="num">{formatNumber(r.photoSessions)}</span> },
    { key: 'noFb', label: 'ครูไม่เขียนเลย', align: 'right', defaultWidth: 130, sortValue: (r) => r.noFb, render: (r) => <span className="num">{r.noFb} / {formatNumber(r.teachers)} คน</span> },
  ]

  const teacherColumns: DataTableColumn<TeacherRow>[] = [
    {
      key: 'name', label: 'ครู', defaultWidth: 220, alwaysVisible: true, sortValue: (t) => t.name,
      render: (t) => {
        const mustTalk = t.sessions >= 10 && t.checked / t.sessions < 0.25
        const goodFb = t.sessions > 0 && t.fbSessions / t.sessions >= 0.25
        return (
          <span className="whitespace-nowrap">
            <span className="font-medium">{t.name}</span>
            {mustTalk && <Pill tone="red" className="ml-2">ต้องคุย</Pill>}
            {goodFb && <Pill tone="emerald" className="ml-2">เขียนประจำ</Pill>}
          </span>
        )
      },
    },
    { key: 'sessions', label: 'คาบที่สอน', align: 'right', defaultWidth: 100, render: (t) => <span className="num">{formatNumber(t.sessions)}</span> },
    { key: 'checked', label: 'เช็คแล้ว', align: 'right', defaultWidth: 100, render: (t) => <span className="num">{formatNumber(t.checked)}</span> },
    rateColumn<TeacherRow>('checkedRate', '% เช็ค', (t) => [t.checked, n(t.sessions)], { defaultWidth: 110 }),
    { key: 'selfChecked', label: 'เช็คเอง', align: 'right', defaultWidth: 100, render: (t) => <span className="num">{formatNumber(t.selfChecked)}</span> },
    rateColumn<TeacherRow>('selfRate', '% เช็คเอง', (t) => [t.selfChecked, n(t.sessions)], { defaultWidth: 110 }),
    { key: 'fbSessions', label: 'คาบมี Feedback', align: 'right', defaultWidth: 120, render: (t) => <span className="num">{formatNumber(t.fbSessions)}</span> },
    rateColumn<TeacherRow>('fbRate', '% Feedback', (t) => [t.fbSessions, n(t.sessions)], { defaultWidth: 110 }),
    { key: 'fbStudents', label: 'เด็กได้ Feedback', align: 'right', defaultWidth: 120, render: (t) => <span className="num">{formatNumber(t.fbStudents)}</span> },
    { key: 'makeup', label: 'ชดเชย เช็ค/ทั้งหมด', align: 'right', defaultWidth: 140, sortValue: (t) => t.makeupTotal, render: (t) => <span className="num">{formatNumber(t.makeupChecked)} / {formatNumber(t.makeupTotal)}</span> },
  ]

  return (
    <div className="app-page lg:p-6 text-base relative min-w-0">
      <LoadingOverlay show={loading && !!data} />
      <div className={cn('min-w-0', loading && data && 'pointer-events-none')}>
        <PageHeader
          className="mb-2 lg:mb-6"
          title="สรุปผลย้อนหลัง"
          icon={ClipboardList}
          iconColor="text-indigo-600"
          description="ยอดขาย · ครูเช็คชื่อ · Teacher Feedback รายเดือน"
          action={
            <Button variant="outline" className="max-lg:hidden" onClick={reload} disabled={loading}>
              <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> รีเฟรช
            </Button>
          }
        />

        <div className="space-y-4 lg:space-y-6 min-w-0">
          <StickyBar className="report-bar">
            <FormSelect value={range} onValueChange={setRange} options={RANGE_OPTIONS} className="lg:w-[280px]" />
            {data && (
              <span className="text-gray-500 max-lg:hidden">
                ข้อมูลสด · ดึงล่าสุด {generatedAt} น. · {rangeText} · * = ถึงวันที่ {thaiDateLabel(data.today)}
              </span>
            )}
          </StickyBar>

          {/* KPI */}
          <div className="report-kpis grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <KpiCard icon={Banknote} gradient="indigo" label="ยอดขาย" value={formatBaht(salesTotal.sales)} sub={`รับเงินจริง ${formatBaht(salesTotal.cash)}`} />
            <KpiCard icon={UserPlus} gradient="blue" label="ลงทะเบียน" value={`${formatNumber(salesTotal.enrollments)} รายการ`} sub={`ครอบครัวใหม่ ${formatNumber(data?.newFamiliesInRange)}`} />
            <KpiCard icon={TestTube} gradient="cyan" label="ทดลองเรียน" value={`${formatNumber(salesTotal.trialAttended)} / ${formatNumber(salesTotal.trialBookings)}`} sub="มาเรียน / จอง" />
            <KpiCard icon={CalendarCheck} gradient="emerald" label="เช็คชื่อแล้ว" value={percentText(teachTotal.checked, teachTotal.sessions)} sub={`${formatNumber(teachTotal.checked)} จาก ${formatNumber(teachTotal.sessions)} คาบ`} />
            <KpiCard icon={MessageSquare} gradient="amber" label="คาบที่มี Feedback" value={percentText(teachTotal.fbSessions, teachTotal.sessions)} sub={`${formatNumber(teachTotal.fbSessions)} คาบ · ${formatNumber(teachTotal.fbStudents)} คน`} />
            <KpiCard icon={UserX} gradient="rose" label="ครูไม่เขียน Feedback เลย" value={`${noFbTeachersRange} คน`} sub={`จาก ${teachers.filter((t) => t.sessions > 0).length} คนที่มีคาบสอน`} />
          </div>

          {/* ---------- ยอดขาย ---------- */}
          <ChartCard className="report-card" title="ยอดขายรายเดือน" description="แท่ง = ยอดขาย (นับตามวันลงทะเบียน) แยกสาขา · เส้น = เงินที่รับจริงในเดือนนั้น">
            <ResponsiveContainer width="100%" height={300}>
              <ComposedChart data={sales} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid {...chartGridProps} />
                <XAxis dataKey="label" tick={chartAxisTick} />
                <YAxis tickFormatter={formatCompact} tick={chartAxisTick} width={48} />
                <ChartTooltip formatter={(v: number) => formatBaht(v)} />
                <Legend wrapperStyle={chartLegendStyle} />
                {branches.map((b) => (
                  <Bar key={b.id} dataKey={`sales_${b.id}`} name={b.name} stackId="s" fill={colorOf(b.id)} />
                ))}
                <Line className="chart-ink" type="linear" dataKey="cash" name="รับเงินจริง" stroke={CHART_COLORS.ink} strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard className="report-card" title="ตัวเลขยอดขาย" contentClassName="overflow-x-auto">
            <ReportTable
              storageKey="rpt-summary-sales" columns={salesColumns} data={sales} getRowId={(r) => String(r.month)} hideFooter
              phone={{
                title: (r) => r.label,
                note: (r) => <>รับเงินจริง <span className="num">{formatBaht(r.cash)}</span></>,
                value: (r) => <span className="num">{formatBaht(r.sales)}</span>,
                hide: ['label', 'sales', 'cash'],
                limit: 13,
              }}
            />
          </ChartCard>

          {/* ---------- เช็คชื่อ + Feedback ---------- */}
          <ChartCard className="report-card"
            title="ครูเช็คชื่อ + Teacher Feedback รายเดือน"
            description="นับเฉพาะคาบเรียนปกติที่สอนไปแล้ว (ไม่รวมคาบยกเลิก) · ครูเช็คเอง = ผู้กดบันทึกเป็นบัญชีของครูคนนั้น"
          >
            <ResponsiveContainer width="100%" height={300}>
              <ComposedChart data={teach} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid {...chartGridProps} />
                <XAxis dataKey="label" tick={chartAxisTick} />
                <YAxis tick={chartAxisTick} width={40} />
                <ChartTooltip formatter={(v: number) => `${formatNumber(v)} คาบ`} />
                <Legend wrapperStyle={chartLegendStyle} />
                <Bar dataKey="sessions" name="คาบที่สอน" fill={CHART_COLORS.muted} radius={[4, 4, 0, 0]} />
                <Bar dataKey="checked" name="เช็คชื่อแล้ว" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
                <Bar dataKey="selfChecked" name="ครูเช็คเอง" fill={CHART_COLORS.green} radius={[4, 4, 0, 0]} />
                <Bar dataKey="fbSessions" name="มี Feedback" fill={CHART_COLORS.amber} radius={[4, 4, 0, 0]} />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard className="report-card" title="ตัวเลขเช็คชื่อ + Feedback" contentClassName="overflow-x-auto">
            <ReportTable
              storageKey="rpt-summary-teach" columns={teachColumns} data={teach} getRowId={(r) => r.month} hideFooter
              phone={{
                title: (r) => r.label,
                note: (r) => <>เช็คชื่อ <span className="num">{formatNumber(r.checked)}</span> จาก <span className="num">{formatNumber(r.sessions)}</span> คาบ</>,
                value: (r) => <RateBadge value={n(r.checked)} total={n(r.sessions)} />,
                hide: ['label', 'sessions', 'checked', 'checkedRate'],
                limit: 13,
              }}
            />
          </ChartCard>

          <ChartCard className="report-card"
            title="รายครู"
            description="เรียงตามจำนวนคาบที่สอน · ต้องคุย = สอน 10 คาบขึ้นไปแต่เช็คชื่อไม่ถึง 25% · เขียนประจำ = มี Feedback ตั้งแต่ 25% ของคาบ"
            action={<FormSelect value={teacherMonth} onValueChange={setTeacherMonth} options={monthOptions} className="lg:w-[240px]" />}
            contentClassName="overflow-x-auto"
          >
            <ReportTable
              storageKey="rpt-summary-teachers" columns={teacherColumns} data={teachers} getRowId={(t) => t.id} hideFooter
              phone={{
                title: (t) => teacherColumns[0].render(t, 0),
                note: (t) => <>เช็คชื่อ <span className="num">{formatNumber(t.checked)}</span> จาก <span className="num">{formatNumber(t.sessions)}</span> คาบ</>,
                value: (t) => <RateBadge value={t.checked} total={n(t.sessions)} />,
                hide: ['name', 'sessions', 'checked', 'checkedRate'],
              }}
            />
          </ChartCard>
        </div>
      </div>
    </div>
  )
}
