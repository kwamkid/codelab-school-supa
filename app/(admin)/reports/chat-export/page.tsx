'use client'

// Export แชทให้ AI (super_admin) — ไฟล์บทสนทนาให้ AI อ่านแล้ววิเคราะห์ว่าแอดมินคนไหนตอบดี/ตรงคำถาม
//  • Markdown (.md) = อ่านง่าย มีคำอธิบาย + คำถามให้ AI อยู่หัวไฟล์ แนบเข้า Claude/ChatGPT ได้เลย
//  • JSONL = 1 บรรทัดต่อห้อง สำหรับเอาไปประมวลผลต่อ / train
//  • ชื่อลูกค้าซ่อนเป็น "ลูกค้า #n" ค่าเริ่มต้น · เบอร์โทร/อีเมลในข้อความถูกซ่อนเสมอ
// API /api/admin/reports/chat-export → RPC get_chat_export

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileText, Bot, MessageCircle, Braces } from 'lucide-react'
import { toast } from 'sonner'
import { useAdminJson } from '@/hooks/useAdminJson'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { authFetch } from '@/lib/auth-fetch'
import { getAllAdminUsers } from '@/lib/services/admin-users'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { StickyBar } from '@/components/ui/sticky-bar'
import { InfoTip } from '@/components/ui/info-tip'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { FormSelect } from '@/components/ui/form-select'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { KpiCard } from '@/components/ui/kpi-card'
import { ReportChips, ReportFold } from '@/components/reports/report-phone'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { addDaysYmd, bangkokToday, formatNumber } from '@/lib/format'

interface CountResult { rooms: number; messages: number; adminMessages: number; truncated: boolean }

const CHANNEL_OPTIONS = [
  { value: 'all', label: 'ทุกช่องทาง' },
  { value: 'line', label: 'LINE' },
  { value: 'facebook', label: 'Facebook' },
]

const EXPORT_NOTES = [
  'ชื่อลูกค้าซ่อนเป็น "ลูกค้า #1" เว้นแต่ติ๊ก "ใส่ชื่อลูกค้า" · เบอร์โทรและอีเมลซ่อนเสมอ',
  'เลือกแอดมิน = เฉพาะห้องที่คนนั้นตอบในช่วงนี้ (ได้ทั้งบทสนทนา)',
  'ไฟล์ .md มีคำอธิบายและคำถามให้ AI อยู่หัวไฟล์ แนบเข้า Claude หรือ ChatGPT ได้เลย',
].join('\n')

export default function ChatExportPage() {
  return (
    <RoleGate roles={['super_admin']}>
      <ChatExport />
    </RoleGate>
  )
}

function ChatExport() {
  usePageRefresh()
  const today = bangkokToday()
  const [range, setRange] = useState<{ from: string; to: string }>({ from: addDaysYmd(today, -6), to: today })
  const [channel, setChannel] = useState('all')
  const [admin, setAdmin] = useState('all')
  const [names, setNames] = useState(false)
  const [groups, setGroups] = useState(false)
  const [admins, setAdmins] = useState<{ value: string; label: string }[]>([])
  const [downloading, setDownloading] = useState<'md' | 'jsonl' | null>(null)
  const busyRef = useRef(false)

  useEffect(() => {
    getAllAdminUsers()
      .then((list) => setAdmins(
        list
          .filter((u) => u.isActive && u.role !== 'teacher')
          .map((u) => ({ value: u.id, label: u.nickname || u.displayName }))
          .sort((a, b) => a.label.localeCompare(b.label, 'th')),
      ))
      .catch(() => setAdmins([]))
  }, [])

  const qs = useMemo(() => {
    const p = new URLSearchParams({ from: range.from, to: range.to })
    if (channel !== 'all') p.set('channel', channel)
    if (admin !== 'all') p.set('admin', admin)
    if (names) p.set('names', '1')
    if (groups) p.set('groups', '1')
    return p.toString()
  }, [range, channel, admin, names, groups])

  const { data: count, loading } = useAdminJson<CountResult>(`/api/admin/reports/chat-export?${qs}&count=1`)

  const download = async (format: 'md' | 'jsonl') => {
    if (busyRef.current) return
    busyRef.current = true
    setDownloading(format)
    try {
      const res = await authFetch(`/api/admin/reports/chat-export?${qs}&format=${format}`)
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'export ไม่สำเร็จ')
      const blob = await res.blob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `codelab-chat-${range.from}_${range.to}.${format}`
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'export ไม่สำเร็จ')
    } finally {
      busyRef.current = false
      setDownloading(null)
    }
  }

  return (
    <div className="space-y-4 lg:space-y-6">
      <StickyBar className="report-bar lg:hidden">
        <DateRangePicker
          value={range}
          onChange={(r) => { if (r?.from && r?.to) setRange({ from: r.from, to: r.to }) }}
          placeholder="แชทระหว่าง"
        />
        <ReportChips label="ช่องทาง" options={CHANNEL_OPTIONS} value={channel} onChange={setChannel} />
      </StickyBar>
      <PageHeader
        className="hidden lg:flex"
        title="Export แชทให้ AI"
        description="ดาวน์โหลดบทสนทนาไปให้ AI วิเคราะห์ว่าใครตอบดี ตอบตรงคำถาม ปิดการขายได้"
        icon={Bot}
        backHref="/reports/chat-admins"
        action={
          <DateRangePicker
            value={range}
            onChange={(r) => { if (r?.from && r?.to) setRange({ from: r.from, to: r.to }) }}
            placeholder="แชทระหว่าง"
            className="w-full sm:w-auto sm:min-w-[260px]"
          />
        }
      />

      <div className="soft-card lg:hidden">
        <div className="soft-row">
          <span className="shrink-0 font-medium">แอดมิน</span>
          <div className="min-w-0 flex-1">
            <FormSelect value={admin} onValueChange={setAdmin} options={[{ value: 'all', label: 'ทุกแอดมิน' }, ...admins]} />
          </div>
        </div>
        <Label className="soft-row min-h-14 justify-between text-base font-medium">
          ใส่ชื่อลูกค้าจริง
          <Switch checked={names} onCheckedChange={setNames} />
        </Label>
        <Label className="soft-row min-h-14 justify-between text-base font-medium">
          รวมกลุ่ม LINE
          <Switch checked={groups} onCheckedChange={setGroups} />
        </Label>
      </div>

      <StickyBar className="hidden lg:flex">
        <FormSelect value={channel} onValueChange={setChannel} options={CHANNEL_OPTIONS} className="w-full sm:w-44" />
        <FormSelect
          value={admin}
          onValueChange={setAdmin}
          options={[{ value: 'all', label: 'ทุกแอดมิน' }, ...admins]}
          className="w-full sm:w-56"
        />
        <Label className="flex items-center gap-2 text-base font-normal cursor-pointer">
          <Checkbox checked={names} onCheckedChange={(v) => setNames(v === true)} />
          ใส่ชื่อลูกค้า
        </Label>
        <Label className="flex items-center gap-2 text-base font-normal cursor-pointer">
          <Checkbox checked={groups} onCheckedChange={(v) => setGroups(v === true)} />
          รวมกลุ่ม LINE
        </Label>
        <InfoTip text={EXPORT_NOTES} label="เกี่ยวกับไฟล์" />
      </StickyBar>

      <div className="relative space-y-4">
        <LoadingOverlay show={loading && !!count} />
        <div className="report-kpis grid grid-cols-2 lg:grid-cols-3 gap-4">
          <KpiCard icon={MessageCircle} label="ห้องแชท" value={count ? formatNumber(count.rooms) : '—'} gradient="indigo" />
          <KpiCard icon={FileText} label="ข้อความ" value={count ? formatNumber(count.messages) : '—'} gradient="blue" />
          <KpiCard icon={Bot} className="max-lg:col-span-2" label="ข้อความที่แอดมินตอบ" value={count ? formatNumber(count.adminMessages) : '—'} gradient="emerald" />
        </div>
        {count?.truncated && (
          <p className="text-base text-amber-700 dark:text-amber-400">⚠️ เกิน 20,000 ข้อความ — ไฟล์จะมีเฉพาะห้องล่าสุด เลือกช่วงวันที่สั้นลงเพื่อให้ครบ</p>
        )}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button onClick={() => download('md')} disabled={!count?.messages || !!downloading}>
            <Download className="w-4 h-4 mr-2" />
            {downloading === 'md' ? 'กำลังเตรียมไฟล์...' : 'ดาวน์โหลดสำหรับ AI (.md)'}
          </Button>
          <Button variant="outline" onClick={() => download('jsonl')} disabled={!count?.messages || !!downloading}>
            <Braces className="w-4 h-4 mr-2" />
            {downloading === 'jsonl' ? 'กำลังเตรียมไฟล์...' : 'JSONL (สำหรับประมวลผลต่อ)'}
          </Button>
        </div>
      </div>

      <ReportFold title="เกี่ยวกับไฟล์">
        {EXPORT_NOTES.split('\n').map((line) => <p key={line}>{line}</p>)}
      </ReportFold>
    </div>
  )
}
