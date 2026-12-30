'use client'

// ประสิทธิภาพแอดมินแชท (super_admin) — port of aoocommerce /reports/chat-admins
//  • 1 "รอบ" = ลูกค้าทักมา (ข้อความแรกหลังจากเราตอบครั้งล่าสุด) → คำตอบแรกของเราหลังจากนั้น
//  • ลูกค้าพิมพ์คำจบ (ขอบคุณ/โอเค/สติกเกอร์) แล้วเงียบ = "ไม่ต้องตอบ" ไม่นับว่าหลุด
//  • หลุด = ไม่มีใครตอบทั้งที่ต้องตอบ · ยกให้แอดมินที่ตอบห้องนั้นล่าสุด (ไม่มี = ห้องไม่มีเจ้าของ)
//  • นับเฉพาะที่ตอบจากหน้าแชทของเรา — ตอบจากแอป LINE OA ระบบมองไม่เห็น
// RPC get_chat_admin_report / get_chat_missed_turns ผ่าน /api/admin/reports/chat-admins

import { useMemo, useState } from 'react'
import { MessageCircle, Timer, Zap, AlertTriangle, CheckCircle2, Users, Download, ExternalLink, ChevronRight } from 'lucide-react'
import { useAdminJson } from '@/hooks/useAdminJson'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { StickyBar } from '@/components/ui/sticky-bar'
import { InfoTip } from '@/components/ui/info-tip'
import { ChatHoursButton, type ChatHours } from '@/components/chat/chat-hours-button'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { FormSelect } from '@/components/ui/form-select'
import { KpiCard } from '@/components/ui/kpi-card'
import { ChartCard } from '@/components/ui/chart-card'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { rateBg } from '@/components/ui/rate-cell'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ReportChips, ReportFold, ReportTable } from '@/components/reports/report-phone'
import { PageLoading } from '@/components/ui/loading'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { Pill } from '@/components/ui/pill'
import { addDaysYmd, bangkokToday, formatDuration, formatNumber, percent, percentText, thaiDateTimeLabel } from '@/lib/format'
import Link from 'next/link'

interface Summary {
  turns: number; answered: number; answeredInApp: number; outside: number
  missed: number; noReplyNeeded: number; within5m: number; medianSec: number | null; rooms: number
}
interface AdminRow {
  adminId: string | null; name: string | null
  answered: number; within5m: number; over1h: number; medianSec: number | null; avgSec: number | null
  rooms: number; messages: number; missed: number
}
interface BucketRow { bucket: number; turns: number; answered: number; missed: number; within5m: number; medianSec: number | null }
interface Report { summary: Summary; admins: AdminRow[]; hours: BucketRow[]; weekdays: BucketRow[]; businessHours: ChatHours | null }

const HOW_COUNTED = [
  '1 รอบ = ลูกค้าทักมา จนแอดมินตอบข้อความแรก',
  'ลูกค้าพิมพ์คำจบ (ขอบคุณ / โอเค / สติกเกอร์) แล้วเงียบ = ไม่ต้องตอบ ไม่นับว่าหลุด',
  'ปล่อยหลุด = ไม่มีใครตอบทั้งที่ควรตอบ นับให้แอดมินที่ตอบห้องนั้นล่าสุด',
  'เวลาตอบนับเฉพาะเวลาทำการ · ไม่นับห้องกลุ่ม LINE',
].join('\n')
interface MissedRow {
  conversationId: string; channel: string; askedAt: string; preview: string; msgs: number
  ownerId: string | null; ownerName: string | null; contactName: string | null
}

const CHANNEL_OPTIONS = [
  { value: 'all', label: 'ทุกช่องทาง' },
  { value: 'line', label: 'LINE' },
  { value: 'facebook', label: 'Facebook' },
]
const WEEKDAYS = ['', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์']

function RateBox({ value, total }: { value: number; total: number }) {
  const p = percent(value, total)
  if (p == null) return <span className="text-gray-400">–</span>
  return <span className="num inline-block rounded px-2 py-0.5" style={{ backgroundColor: rateBg(p) }}>{p}%</span>
}

export default function ChatAdminsReportPage() {
  return (
    <RoleGate roles={['super_admin']}>
      <ChatAdminsReport />
    </RoleGate>
  )
}

function ChatAdminsReport() {
  usePageRefresh()
  const today = bangkokToday()
  const [range, setRange] = useState<{ from: string; to: string }>({ from: addDaysYmd(today, -29), to: today })
  const [channel, setChannel] = useState('all')
  const [view, setView] = useState<'hours' | 'weekdays'>('hours')
  const [missedOwner, setMissedOwner] = useState<{ key: string; label: string } | null>(null)

  const qs = `from=${range.from}&to=${range.to}${channel !== 'all' ? `&channel=${channel}` : ''}`
  const { data, loading, reload } = useAdminJson<Report>(`/api/admin/reports/chat-admins?${qs}`)
  const s = data?.summary

  const adminColumns = useMemo<DataTableColumn<AdminRow>[]>(() => [
    {
      key: 'name', label: 'แอดมิน', alwaysVisible: true, grow: true,
      sortValue: (r) => r.name || '',
      render: (r) => r.adminId
        ? <span className="font-medium">{r.name}</span>
        : <span className="text-gray-500">ไม่มีเจ้าของห้อง</span>,
    },
    { key: 'answered', label: 'ตอบ (รอบ)', align: 'right', sortValue: (r) => r.answered, render: (r) => <span className="num">{formatNumber(r.answered)}</span> },
    { key: 'median', label: 'ตอบภายใน (กลาง)', align: 'right', sortValue: (r) => r.medianSec ?? Infinity, render: (r) => <span className="num">{formatDuration(r.medianSec)}</span> },
    { key: 'avg', label: 'เฉลี่ย', align: 'right', defaultVisible: false, sortValue: (r) => r.avgSec ?? Infinity, render: (r) => <span className="num">{formatDuration(r.avgSec)}</span> },
    { key: 'within5m', label: 'ใน 5 นาที', align: 'center', sortValue: (r) => percent(r.within5m, r.answered) ?? -1, render: (r) => <RateBox value={r.within5m} total={r.answered} /> },
    { key: 'over1h', label: 'ช้าเกิน 1 ชม.', align: 'right', sortValue: (r) => r.over1h, render: (r) => <span className={r.over1h ? 'num text-amber-600 font-medium' : 'num text-gray-400'}>{formatNumber(r.over1h)}</span> },
    {
      key: 'missed', label: 'ปล่อยหลุด', align: 'right', sortValue: (r) => r.missed, stopPropagation: true,
      render: (r) => r.missed
        ? (
          <Button variant="link" className="h-auto p-0 max-lg:-my-2.5 max-lg:h-11 max-lg:min-w-11 max-lg:justify-end num text-red-600 font-semibold"
            onClick={() => setMissedOwner({ key: r.adminId || 'none', label: r.adminId ? r.name || '' : 'ห้องไม่มีเจ้าของ' })}>
            {formatNumber(r.missed)}
          </Button>
        )
        : <span className="num text-gray-400">0</span>,
    },
    { key: 'rooms', label: 'ห้อง', align: 'right', sortValue: (r) => r.rooms, render: (r) => <span className="num">{formatNumber(r.rooms)}</span> },
    { key: 'messages', label: 'ข้อความที่ส่ง', align: 'right', sortValue: (r) => r.messages, render: (r) => <span className="num">{formatNumber(r.messages)}</span> },
  ], [])

  const bucketColumns = useMemo<DataTableColumn<BucketRow>[]>(() => [
    {
      key: 'bucket', label: view === 'hours' ? 'ลูกค้าทักช่วง' : 'วัน', alwaysVisible: true,
      sortValue: (r) => r.bucket,
      render: (r) => view === 'hours'
        ? <span className="num">{String(r.bucket).padStart(2, '0')}:00–{String(r.bucket).padStart(2, '0')}:59</span>
        : WEEKDAYS[r.bucket],
    },
    { key: 'turns', label: 'ทักมา (รอบ)', align: 'right', sortValue: (r) => r.turns, render: (r) => <span className="num">{formatNumber(r.turns)}</span> },
    { key: 'answered', label: 'ตอบแล้ว', align: 'center', sortValue: (r) => percent(r.answered, r.turns) ?? -1, render: (r) => <RateBox value={r.answered} total={r.turns} /> },
    { key: 'median', label: 'ตอบภายใน (กลาง)', align: 'right', sortValue: (r) => r.medianSec ?? Infinity, render: (r) => <span className="num">{formatDuration(r.medianSec)}</span> },
    { key: 'within5m', label: 'ใน 5 นาที', align: 'center', sortValue: (r) => percent(r.within5m, r.answered) ?? -1, render: (r) => <RateBox value={r.within5m} total={r.answered} /> },
    { key: 'missed', label: 'หลุด', align: 'right', sortValue: (r) => r.missed, render: (r) => <span className={r.missed ? 'num text-red-600 font-medium' : 'num text-gray-400'}>{formatNumber(r.missed)}</span> },
  ], [view])

  if (!data && loading) return <PageLoading />

  const lowCoverage = s && s.turns > 20 && s.answered < s.turns * 0.2

  return (
    <div className="space-y-4 lg:space-y-6">
      <StickyBar className="report-bar lg:hidden">
        <DateRangePicker
          value={range}
          onChange={(r) => { if (r?.from && r?.to) setRange({ from: r.from, to: r.to }) }}
          placeholder="ลูกค้าทักระหว่าง"
        />
        <ReportChips label="ช่องทาง" options={CHANNEL_OPTIONS} value={channel} onChange={setChannel} />
      </StickyBar>
      <PageHeader
        className="hidden lg:flex"
        title="ประสิทธิภาพแอดมินแชท"
        description="ใครตอบกี่รอบ ตอบเร็วแค่ไหน และปล่อยแชทหลุดกี่ห้อง"
        icon={Users}
        backHref="/reports/business"
        action={
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <DateRangePicker
              value={range}
              onChange={(r) => { if (r?.from && r?.to) setRange({ from: r.from, to: r.to }) }}
              placeholder="ลูกค้าทักระหว่าง"
              className="w-full sm:w-auto sm:min-w-[260px]"
            />
            <Link href="/reports/chat-export">
              <Button variant="outline" className="w-full sm:w-auto"><Download className="w-4 h-4 mr-2" />Export แชทให้ AI</Button>
            </Link>
          </div>
        }
      />

      <StickyBar className="hidden lg:flex">
        <FormSelect value={channel} onValueChange={setChannel} options={CHANNEL_OPTIONS} className="w-full sm:w-48" />
        <ChatHoursButton value={data?.businessHours ?? null} onSaved={reload} />
        <InfoTip text={HOW_COUNTED} />
      </StickyBar>

      {lowCoverage && (
        <Alert className="max-lg:rounded-2xl border-amber-300 bg-amber-50 dark:bg-amber-950/30">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          <AlertDescription className="text-base"><p>
            ระบบเห็นการตอบแค่ {formatNumber(s!.answered)} จาก {formatNumber(s!.turns)} รอบ — ตอบจากแอป LINE OA ระบบมองไม่เห็น ให้ทีมตอบจาก <Link href="/chat" className="underline font-medium">หน้าแชท</Link></p>
          </AlertDescription>
        </Alert>
      )}

      {data && s && (
        <div className="relative space-y-4 lg:space-y-6">
          <LoadingOverlay show={loading} />

          <div className="report-kpis grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <KpiCard icon={MessageCircle} label="ลูกค้าทักมา" value={formatNumber(s.turns)} sub={`${formatNumber(s.rooms)} ห้อง`} gradient="indigo" />
            <KpiCard icon={CheckCircle2} label="ตอบแล้ว" value={percentText(s.answered, s.turns)} sub={`${formatNumber(s.answered)} รอบ · นอกแอป ${formatNumber(s.outside)}`} gradient="emerald" />
            <KpiCard icon={Timer} label="ตอบภายใน (ค่ากลาง)" value={formatDuration(s.medianSec)} gradient="blue" />
            <KpiCard icon={Zap} label="ตอบใน 5 นาที" value={percentText(s.within5m, s.answered)} sub={`${formatNumber(s.within5m)} รอบ`} gradient="cyan" />
            <KpiCard icon={AlertTriangle} label="ปล่อยหลุด" value={formatNumber(s.missed)} sub={percentText(s.missed, s.turns)} gradient="rose" />
            <KpiCard icon={MessageCircle} label="ไม่ต้องตอบ (คำจบ)" value={formatNumber(s.noReplyNeeded)} gradient="violet" />
          </div>
          <div className="flex justify-end lg:-mt-3">
            <Button variant="outline" className="max-lg:w-full" onClick={() => setMissedOwner({ key: '', label: 'ทุกคน' })} disabled={!s.missed}>
              <AlertTriangle className="w-4 h-4 mr-2 text-red-600" />ดูแชทที่หลุดทั้งหมด ({formatNumber(s.missed)})
            </Button>
          </div>

          <ChartCard className="report-card" title="รายแอดมิน" description="ค่ากลาง = ครึ่งหนึ่งของรอบตอบเร็วกว่านี้ (ไม่โดนรอบที่ช้ามาก ๆ ดึง) · กดตัวเลข 'ปล่อยหลุด' เพื่อดูห้อง">
            <ReportTable
              storageKey="rpt-chat-admins"
              columns={adminColumns}
              data={data.admins}
              getRowId={(r) => r.adminId || 'none'}
              emptyMessage="ยังไม่มีแอดมินตอบแชทจากหน้าแชทในช่วงนี้"
              hideFooter
              phone={{
                title: (r) => (r.adminId ? r.name : 'ไม่มีเจ้าของห้อง'),
                note: (r) => <>ตอบภายใน <span className="num">{formatDuration(r.medianSec)}</span>{r.missed > 0 && <> · หลุด <span className="num text-red-600 dark:text-red-400">{formatNumber(r.missed)}</span></>}</>,
                value: (r) => <><span className="num">{formatNumber(r.answered)}</span> รอบ</>,
                hide: ['name', 'answered', 'median'],
              }}
            />
          </ChartCard>

          <ChartCard className="report-card"
            title={view === 'hours' ? 'รายชั่วโมง' : 'รายวันในสัปดาห์'}
            description="ช่วงไหนลูกค้าทักเยอะ ช่วงไหนตอบช้า/หลุดบ่อย — ใช้จัดเวรแอดมิน"
            action={
              <Tabs value={view} onValueChange={(v) => setView(v as 'hours' | 'weekdays')}>
                <TabsList>
                  <TabsTrigger value="hours" className="max-lg:h-11">รายชั่วโมง</TabsTrigger>
                  <TabsTrigger value="weekdays" className="max-lg:h-11">รายวัน</TabsTrigger>
                </TabsList>
              </Tabs>
            }
          >
            <ReportTable
              key={view}
              storageKey={`rpt-chat-admins-${view}`}
              columns={bucketColumns}
              data={view === 'hours' ? data.hours : data.weekdays}
              getRowId={(r) => String(r.bucket)}
              emptyMessage="ไม่มีข้อมูล"
              hideFooter
              phone={{
                title: (r) => bucketColumns[0].render(r, 0),
                value: (r) => (
                  <span className="flex items-center gap-3">
                    <span><span className="num">{formatNumber(r.turns)}</span> รอบ</span>
                    <span className="w-24 text-sm font-normal">ตอบ <RateBox value={r.answered} total={r.turns} /></span>
                  </span>
                ),
                hide: ['bucket', 'turns', 'answered'],
                filter: (r) => r.turns > 0,
                limit: 24,
              }}
            />
          </ChartCard>

          <div className="space-y-4 lg:hidden">
            <div className="soft-card">
              <div className="soft-row flex-wrap justify-between">
                <span className="font-medium">เวลาทำการ</span>
                <ChatHoursButton value={data.businessHours} onSaved={reload} />
              </div>
              <Link href="/reports/chat-export" className="soft-row min-h-14">
                <Download className="size-5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 font-medium">Export แชทให้ AI</span>
                <ChevronRight className="soft-row-chevron" />
              </Link>
            </div>
            <ReportFold title="ตัวเลขนี้นับยังไง">
              {HOW_COUNTED.split('\n').map((line) => <p key={line}>{line}</p>)}
            </ReportFold>
          </div>
        </div>
      )}

      <MissedDialog
        open={!!missedOwner}
        onClose={() => setMissedOwner(null)}
        qs={qs}
        owner={missedOwner}
      />
    </div>
  )
}

function MissedDialog({ open, onClose, qs, owner }: {
  open: boolean; onClose: () => void; qs: string; owner: { key: string; label: string } | null
}) {
  const url = open ? `/api/admin/reports/chat-admins?${qs}&list=missed${owner?.key ? `&owner=${owner.key}` : ''}` : null
  const { data, loading } = useAdminJson<{ rows: MissedRow[] }>(url)

  const columns = useMemo<DataTableColumn<MissedRow>[]>(() => [
    { key: 'askedAt', label: 'ลูกค้าทักเมื่อ', sortValue: (r) => r.askedAt, render: (r) => <span className="num whitespace-nowrap">{thaiDateTimeLabel(r.askedAt)}</span> },
    {
      key: 'contact', label: 'ลูกค้า', sortValue: (r) => r.contactName || '',
      render: (r) => (
        <span className="flex items-center gap-2">
          <Pill tone={r.channel === 'line' ? 'green' : 'blue'} size="sm">{r.channel === 'line' ? 'LINE' : 'FB'}</Pill>
          <span className="font-medium">{r.contactName || '-'}</span>
        </span>
      ),
    },
    { key: 'preview', label: 'ข้อความ', grow: true, render: (r) => <span className="line-clamp-2">{r.preview}</span> },
    { key: 'owner', label: 'เจ้าของห้อง', sortValue: (r) => r.ownerName || '', render: (r) => r.ownerName || <span className="text-gray-400">ไม่มี</span> },
    {
      key: 'open', label: '', align: 'right', stopPropagation: true,
      render: (r) => (
        <Link href={`/chat?c=${r.conversationId}`} target="_blank">
          <Button variant="ghost" size="icon" aria-label="เปิดห้องแชท"><ExternalLink className="w-4 h-4" /></Button>
        </Link>
      ),
    },
  ], [])

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>แชทที่หลุด · {owner?.label}</DialogTitle>
          <DialogDescription className="text-base">
            ลูกค้าถามแล้วไม่มีใครตอบ (ไม่รวมคำจบ/สติกเกอร์) · <span className="max-lg:hidden">กดไอคอนเพื่อเปิดห้องในแท็บใหม่</span><span className="lg:hidden">แตะเพื่อเปิดห้องแชท</span> · แสดงล่าสุด 300 รายการ
          </DialogDescription>
        </DialogHeader>
        <DataTable
          storageKey="rpt-chat-missed"
          columns={columns}
          data={data?.rows || []}
          getRowId={(r) => `${r.conversationId}:${r.askedAt}`}
          loading={loading}
          emptyMessage="ไม่มีแชทที่หลุด"
          pageSize={20}
          mobileCardRender={(r) => (
            <Link href={`/chat?c=${r.conversationId}`} target="_blank" className="-m-4 flex items-center gap-2 p-4">
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-center gap-2">
                  <Pill tone={r.channel === 'line' ? 'green' : 'blue'} size="sm">{r.channel === 'line' ? 'LINE' : 'FB'}</Pill>
                  <span className="min-w-0 truncate font-semibold">{r.contactName || '-'}</span>
                </span>
                <span className="line-clamp-2 break-words">{r.preview}</span>
                <span className="block text-sm text-muted-foreground">
                  <span className="num">{thaiDateTimeLabel(r.askedAt)}</span>{r.ownerName && ` · ${r.ownerName}`}
                </span>
              </span>
              <ChevronRight className="soft-row-chevron" />
            </Link>
          )}
        />
      </DialogContent>
    </Dialog>
  )
}
