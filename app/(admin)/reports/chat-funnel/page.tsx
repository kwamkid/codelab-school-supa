'use client'

// กรวยขายจากแชท (super_admin) — แชทที่เริ่มคุยในช่วงที่เลือก ไปถึงขั้นไหนแล้ว แยกตามโฆษณาที่พามา
//  • นับสะสม: คนที่ชำระแล้วนับเป็น "นัดทดลอง" และ "มาทดลอง" ด้วย
//  • ลงทะเบียน/ชำระ/ยอดขาย นับเฉพาะที่เกิดหลังเริ่มแชท (นักเรียนเก่าที่กดแอดไม่ทำให้แอดดูดีเกินจริง)
//  • ขั้นคำนวณจากข้อมูลจริง (จองทดลอง เช็คชื่อ ลงทะเบียน จ่ายเงิน) — ดู lib/chat/funnel.ts
// ข้อมูลจาก RPC get_chat_funnel_report ผ่าน /api/admin/reports/chat-funnel

import { useMemo, useState } from 'react'
import { Megaphone, MessageCircle, CalendarCheck, UserCheck, GraduationCap, Wallet, Target } from 'lucide-react'
import { useAdminJson } from '@/hooks/useAdminJson'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { KpiCard } from '@/components/ui/kpi-card'
import { ChartCard } from '@/components/ui/chart-card'
import { rateColumn } from '@/components/ui/rate-cell'
import type { DataTableColumn } from '@/components/ui/data-table'
import { StickyBar } from '@/components/ui/sticky-bar'
import { ReportFold, ReportTable } from '@/components/reports/report-phone'
import { PageLoading } from '@/components/ui/loading'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { Pill } from '@/components/ui/pill'
import { addDaysYmd, bangkokToday, formatBaht, formatNumber, percent } from '@/lib/format'
import { FUNNEL_STAGES, FUNNEL_EXITS } from '@/lib/chat/funnel'

interface Counts {
  chats: number
  interested: number
  booked: number
  attended: number
  enrolled: number
  paid: number
  lost: number
  revenue: number
}
interface ReportRow extends Counts { campaign: string; ad: string }
/** one table row: a campaign (with its ads as sub-rows when there is more than one) or an ad */
interface FunnelRow { id: string; kind: 'campaign' | 'ad'; campaign: string; ad: string; c: Counts; ads?: FunnelRow[] }
interface Report {
  from: string
  to: string
  totals: Counts & { fromAds: number }
  byStage: Record<string, number>
  rows: ReportRow[]
}

const STEPS: { key: keyof Counts; label: string }[] = [
  { key: 'chats', label: 'ทักเข้ามา' },
  { key: 'interested', label: 'สนใจคอร์ส' },
  { key: 'booked', label: 'นัดทดลองเรียน' },
  { key: 'attended', label: 'มาทดลองแล้ว' },
  { key: 'enrolled', label: 'ลงทะเบียน' },
  { key: 'paid', label: 'ชำระแล้ว' },
]

export default function ChatFunnelReportPage() {
  return (
    <RoleGate roles={['super_admin']}>
      <ChatFunnelReport />
    </RoleGate>
  )
}

function ChatFunnelReport() {
  usePageRefresh()
  const today = bangkokToday()
  const [range, setRange] = useState<{ from: string; to: string }>({ from: addDaysYmd(today, -29), to: today })
  const url = `/api/admin/reports/chat-funnel?from=${range.from}&to=${range.to}`
  const { data, loading } = useAdminJson<Report>(url)

  const groupedByCampaign = useMemo(() => {
    const map = new Map<string, ReportRow[]>()
    for (const r of data?.rows || []) {
      const key = r.campaign || ''
      map.set(key, [...(map.get(key) || []), r])
    }
    const sum = (rows: ReportRow[]): Counts => rows.reduce((a, r) => ({
      chats: a.chats + r.chats, interested: a.interested + r.interested, booked: a.booked + r.booked,
      attended: a.attended + r.attended, enrolled: a.enrolled + r.enrolled, paid: a.paid + r.paid,
      lost: a.lost + r.lost, revenue: a.revenue + Number(r.revenue || 0),
    }), { chats: 0, interested: 0, booked: 0, attended: 0, enrolled: 0, paid: 0, lost: 0, revenue: 0 })
    return Array.from(map.entries())
      .map(([campaign, rows]) => ({ campaign, rows: rows.sort((a, b) => b.chats - a.chats), total: sum(rows) }))
      .sort((a, b) => (a.campaign === '' ? 1 : b.campaign === '' ? -1 : b.total.chats - a.total.chats))
  }, [data])

  const tableRows = useMemo<FunnelRow[]>(() => groupedByCampaign.map((g) => {
    const multi = g.rows.length > 1 || (!!g.rows[0]?.ad && g.rows[0].ad !== g.campaign)
    return {
      id: `c:${g.campaign}`, kind: 'campaign', campaign: g.campaign, ad: '', c: g.total,
      ads: multi ? g.rows.map((r) => ({ id: `a:${g.campaign}|${r.ad}`, kind: 'ad' as const, campaign: g.campaign, ad: r.ad, c: r })) : undefined,
    }
  }), [groupedByCampaign])

  const columns = useMemo<DataTableColumn<FunnelRow>[]>(() => {
    const t = data?.totals
    const rate = (key: keyof Counts, label: string) => rateColumn<FunnelRow>(key, label, (r) => [r.c[key], r.c.chats],
      { footer: t ? [t[key], t.chats] : undefined, defaultWidth: 110 })
    return [
      {
        key: 'name', label: 'แคมเปญ / แอด', alwaysVisible: true, grow: true, defaultWidth: 280,
        sortValue: (r) => r.kind === 'ad' ? r.ad : r.campaign || '\uffff',
        render: (r) => r.kind === 'ad' ? (
          <span className="text-muted-foreground">{r.ad || '—'}</span>
        ) : r.campaign ? (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Megaphone className="w-4 h-4 text-pink-500 shrink-0" />{r.campaign}
            {r.ads && <span className="font-normal text-muted-foreground">· {r.ads.length} แอด</span>}
          </span>
        ) : (
          <span className="text-muted-foreground">ไม่ได้มาจากโฆษณา</span>
        ),
        footer: 'รวม',
      },
      { key: 'chats', label: 'แชท', align: 'right', defaultWidth: 90, sortValue: (r) => r.c.chats,
        render: (r) => <span className="num">{formatNumber(r.c.chats)}</span>, footer: t ? <span className="num">{formatNumber(t.chats)}</span> : undefined },
      rate('booked', 'นัดทดลอง'),
      rate('attended', 'มาทดลอง'),
      rate('enrolled', 'ลงทะเบียน'),
      rate('paid', 'ชำระ'),
      { key: 'lost', label: 'หลุด', align: 'right', defaultWidth: 90, sortValue: (r) => r.c.lost,
        render: (r) => <span className="num text-muted-foreground">{formatNumber(r.c.lost)}</span>, footer: t ? <span className="num">{formatNumber(t.lost)}</span> : undefined },
      { key: 'revenue', label: 'ยอดขาย', align: 'right', defaultWidth: 130, sortValue: (r) => Number(r.c.revenue || 0),
        render: (r) => <span className="num">{formatBaht(r.c.revenue)}</span>, footer: t ? <span className="num">{formatBaht(t.revenue)}</span> : undefined },
    ]
  }, [data])

  if (loading && !data) return <PageLoading />
  const t = data?.totals

  return (
    <div className="space-y-4 lg:space-y-6">
      <StickyBar className="report-bar lg:hidden">
        <DateRangePicker
          value={range}
          onChange={(r) => { if (r?.from && r?.to) setRange({ from: r.from, to: r.to }) }}
          placeholder="แชทที่เริ่มคุยระหว่าง"
        />
      </StickyBar>
      <PageHeader
        className="hidden lg:flex"
        title="กรวยขายจากแชท"
        description="แชทที่เริ่มคุยในช่วงนี้ ไปถึงขั้นไหนแล้ว และมาจากโฆษณาไหน"
        icon={Target}
        backHref="/reports/business"
        action={
          <DateRangePicker
            value={range}
            onChange={(r) => { if (r?.from && r?.to) setRange({ from: r.from, to: r.to }) }}
            placeholder="แชทที่เริ่มคุยระหว่าง"
            className="w-full sm:w-auto sm:min-w-[260px]"
          />
        }
      />

      {data && t && (
        <div className="relative space-y-4 lg:space-y-6">
          <LoadingOverlay show={loading} />

          <div className="report-kpis grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <KpiCard icon={MessageCircle} label="แชทใหม่" value={formatNumber(t.chats)} sub={`จากโฆษณา ${formatNumber(t.fromAds)}`} gradient="indigo" />
            <KpiCard icon={CalendarCheck} label="นัดทดลองเรียน" value={formatNumber(t.booked)} sub={rateText(t.booked, t.chats)} gradient="blue" />
            <KpiCard icon={UserCheck} label="มาทดลองแล้ว" value={formatNumber(t.attended)} sub={rateText(t.attended, t.booked, 'ของคนที่นัด')} gradient="violet" />
            <KpiCard icon={GraduationCap} label="ลงทะเบียน" value={formatNumber(t.enrolled)} sub={rateText(t.enrolled, t.chats)} gradient="amber" />
            <KpiCard icon={Wallet} label="ชำระแล้ว" value={formatNumber(t.paid)} sub={rateText(t.paid, t.chats)} gradient="emerald" />
            <KpiCard icon={Megaphone} label="ยอดขายจากแชทชุดนี้" value={formatBaht(t.revenue)} sub={t.paid ? `เฉลี่ย ${formatBaht(t.revenue / Math.max(t.enrolled, 1))} / ครอบครัว` : undefined} gradient="rose" />
          </div>

          <p className="text-sm text-muted-foreground max-lg:hidden">
            ช่วงวันที่ = วันที่เริ่มแชท · ขั้นเลื่อนเองจากข้อมูลจริง (จองทดลอง · เช็คชื่อ · ลงทะเบียน · จ่ายเงิน) — แชทที่ยังไม่ได้ผูกกับผู้ปกครอง
            ระบบจะรู้ได้เฉพาะเมื่อจองทดลอง/ลงทะเบียนจากหน้าแชท หรือเบอร์ตรงกัน · ข้อมูลโฆษณาเริ่มเก็บ 20 พ.ย. 69
          </p>

          <ChartCard className="report-card" title="กรวยขาย" description="นับสะสม — ทุกแถวเทียบกับจำนวนแชททั้งหมด">
            <div className="space-y-3.5 lg:space-y-2">
              {STEPS.map((s) => {
                const v = Number(t[s.key] || 0)
                const p = percent(v, t.chats) ?? 0
                return (
                  <div key={s.key} className="flex items-center gap-x-3 gap-y-1.5 max-lg:flex-wrap">
                    <span className="w-36 shrink-0 text-base max-lg:w-auto max-lg:flex-1">{s.label}</span>
                    <div className="flex-1 h-8 max-lg:order-last max-lg:h-4 max-lg:basis-full rounded-md bg-gray-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-primary/80 rounded-md" style={{ width: `${Math.max(p, v > 0 ? 2 : 0)}%` }} />
                    </div>
                    <span className="num w-28 shrink-0 text-right text-base max-lg:w-auto">{formatNumber(v)} <span className="text-muted-foreground">({p}%)</span></span>
                  </div>
                )
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <span className="text-sm text-muted-foreground mr-1">ตอนนี้อยู่ขั้น:</span>
              {[...FUNNEL_STAGES, ...FUNNEL_EXITS].filter((s) => data.byStage[s.key]).map((s) => (
                <Pill key={s.key} tone={s.tone}>{s.label} {formatNumber(data.byStage[s.key])}</Pill>
              ))}
            </div>
          </ChartCard>

          <ChartCard className="report-card" title="แยกตามโฆษณา" description="แคมเปญ → แอด · % เทียบกับแชทของแอดนั้น">
            <ReportTable
              storageKey="report-chat-funnel"
              columns={columns}
              data={tableRows}
              getRowId={(r) => r.id}
              getSubRows={(r) => r.ads}
              emptyIcon={MessageCircle}
              emptyMessage="ไม่มีแชทใหม่ในช่วงนี้"
              hideFooter
              phone={{
                title: (r) => r.campaign || 'ไม่ได้มาจากโฆษณา',
                note: (r) => <>ลงทะเบียน <span className="num">{formatNumber(r.c.enrolled)}</span> · <span className="num">{formatBaht(r.c.revenue)}</span>{r.ads && <> · {r.ads.length} แอด</>}</>,
                value: (r) => <><span className="num">{formatNumber(r.c.chats)}</span> แชท</>,
                total: <><span className="num">{formatNumber(t.chats)}</span> แชท</>,
                hide: ['name', 'chats'],
                more: (r) => r.ads && (
                  <div className="space-y-2 border-t border-border pt-2">
                    {r.ads.map((a) => (
                      <div key={a.id}>
                        <span className="block break-words font-medium">{a.ad || '—'}</span>
                        <span className="block text-sm text-muted-foreground">
                          แชท <span className="num">{formatNumber(a.c.chats)}</span> · นัด <span className="num">{formatNumber(a.c.booked)}</span> · ลงทะเบียน <span className="num">{formatNumber(a.c.enrolled)}</span> · <span className="num">{formatBaht(a.c.revenue)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ),
              }}
            />
          </ChartCard>

          <ReportFold title="ตัวเลขนี้นับยังไง">
            <p>ช่วงวันที่ = วันที่เริ่มแชท · ขั้นเลื่อนเองจากข้อมูลจริง (จองทดลอง · เช็คชื่อ · ลงทะเบียน · จ่ายเงิน)</p>
            <p>แชทที่ยังไม่ได้ผูกกับผู้ปกครอง ระบบจะรู้ได้เฉพาะเมื่อจองทดลอง/ลงทะเบียนจากหน้าแชท หรือเบอร์ตรงกัน</p>
            <p>ข้อมูลโฆษณาเริ่มเก็บ 20 พ.ย. 69</p>
          </ReportFold>
        </div>
      )}
    </div>
  )
}

function rateText(v: number, of: number, suffix = 'ของแชท') {
  const p = percent(v, of)
  return p == null ? undefined : `${p}% ${suffix}`
}
