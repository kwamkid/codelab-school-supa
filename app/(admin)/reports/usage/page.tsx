'use client'

// สถิติการใช้งาน (super_admin เท่านั้น — เมนูกลุ่ม "ผู้บริหาร") — เมนูไหนถูกเปิดบ่อยแค่ไหน โดยใคร
// ใช้ตัดสินใจว่าเมนู/รายงานไหนควรเก็บ ย้าย หรือตัดทิ้ง
// ข้อมูลจาก admin_page_views (admin layout log ทุกการเปิดหน้า) → RPC get_menu_usage

import { useState } from 'react'
import { Activity, RefreshCw } from 'lucide-react'
import { useAdminJson } from '@/hooks/useAdminJson'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { FormSelect } from '@/components/ui/form-select'
import { ChartCard } from '@/components/ui/chart-card'
import type { DataTableColumn } from '@/components/ui/data-table'
import { StickyBar } from '@/components/ui/sticky-bar'
import { ReportChips, ReportTable } from '@/components/reports/report-phone'
import { EmptyState } from '@/components/ui/empty-state'
import { PageLoading } from '@/components/ui/loading'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

interface MenuRow {
  /** sidebar href (stable grouping key) */
  key: string
  menu: string
  views: number
  users: number
  daysUsed: number
  lastAt: string
  bySuper: number
  byBranch: number
  byTeacher: number
}
interface UserRow { id: string | null; name: string | null; role: string | null; views: number; menus: number; lastAt: string }
interface UsageData { since: string | null; days: number; totalViews: number; menus: MenuRow[]; users: UserRow[] }

const DAY_OPTIONS = [
  { value: '7', label: '7 วันล่าสุด' },
  { value: '30', label: '30 วันล่าสุด' },
  { value: '90', label: '90 วันล่าสุด' },
]

const ROLE_LABEL: Record<string, string> = { super_admin: 'Super Admin', branch_admin: 'แอดมินสาขา', teacher: 'ครู' }


function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 60) return `${Math.max(1, mins)} นาทีก่อน`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs} ชม.ก่อน`
  return `${Math.round(hrs / 24)} วันก่อน`
}

export default function UsagePage() {
  return (
    <RoleGate roles={['super_admin']}>
      <Usage />
    </RoleGate>
  )
}

function Usage() {
  usePageRefresh()
  const [days, setDays] = useState('30')
  const { data, loading, reload: load } = useAdminJson<UsageData>(`/api/admin/reports/usage?days=${days}`, 'โหลดสถิติไม่สำเร็จ')

  if (loading && !data) return <PageLoading />

  const maxViews = Math.max(1, ...(data?.menus ?? []).map((m) => m.views))
  const sinceText = data?.since
    ? new Date(data.since).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })
    : null

  const menuColumns: DataTableColumn<MenuRow>[] = [
    { key: 'menu', label: 'เมนู', defaultWidth: 180, alwaysVisible: true, render: (m) => <span className="font-medium">{m.menu}</span> },
    {
      key: 'views', label: 'เปิดหน้า (ครั้ง)', defaultWidth: 200, sortValue: (m) => m.views,
      render: (m) => (
        <div className="flex items-center gap-2 num">
          <div className="h-2 rounded-full bg-teal-500" style={{ width: `${Math.max(3, (m.views / maxViews) * 120)}px` }} />
          {formatNumber(m.views)}
        </div>
      ),
    },
    { key: 'users', label: 'คนใช้', align: 'right', defaultWidth: 90, render: (m) => <span className="num">{m.users}</span> },
    { key: 'daysUsed', label: 'วันที่ใช้', align: 'right', defaultWidth: 90, render: (m) => <span className="num">{m.daysUsed}</span> },
    { key: 'bySuper', label: 'Super Admin', align: 'right', defaultWidth: 110, render: (m) => <span className="num">{m.bySuper || '–'}</span> },
    { key: 'byBranch', label: 'แอดมินสาขา', align: 'right', defaultWidth: 110, render: (m) => <span className="num">{m.byBranch || '–'}</span> },
    { key: 'byTeacher', label: 'ครู', align: 'right', defaultWidth: 80, render: (m) => <span className="num">{m.byTeacher || '–'}</span> },
    { key: 'lastAt', label: 'ล่าสุด', align: 'right', defaultWidth: 110, render: (m) => <span className="whitespace-nowrap text-gray-500">{ago(m.lastAt)}</span> },
  ]

  const userColumns: DataTableColumn<UserRow>[] = [
    { key: 'name', label: 'ชื่อ', defaultWidth: 180, alwaysVisible: true, sortValue: (u) => u.name, render: (u) => <span className="font-medium">{u.name || 'ไม่ทราบชื่อ'}</span> },
    { key: 'role', label: 'บทบาท', defaultWidth: 130, sortValue: (u) => (u.role && ROLE_LABEL[u.role]) || u.role, render: (u) => (u.role && ROLE_LABEL[u.role]) || u.role || '—' },
    { key: 'views', label: 'เปิดหน้า (ครั้ง)', align: 'right', defaultWidth: 120, render: (u) => <span className="num">{formatNumber(u.views)}</span> },
    { key: 'menus', label: 'จำนวนเมนูที่ใช้', align: 'right', defaultWidth: 120, render: (u) => <span className="num">{u.menus}</span> },
    { key: 'lastAt', label: 'ล่าสุด', align: 'right', defaultWidth: 110, render: (u) => <span className="whitespace-nowrap text-gray-500">{ago(u.lastAt)}</span> },
  ]

  return (
    <div className="lg:p-6 text-base min-w-0">
      <PageHeader
        className="hidden lg:flex"
        title="สถิติการใช้งาน"
        icon={Activity}
        iconColor="text-teal-600"
        description="เมนูไหนถูกเปิดบ่อยแค่ไหน โดยใคร — ใช้ตัดสินใจว่าเมนูไหนควรเก็บหรือตัด"
        action={
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> รีเฟรช
          </Button>
        }
      />

      <div className="space-y-4 lg:space-y-6 min-w-0">
        <StickyBar className="report-bar lg:hidden">
          <ReportChips label="ช่วงเวลา" options={DAY_OPTIONS.map((o) => ({ value: o.value, label: `${o.value} วัน` }))} value={days} onChange={setDays} />
        </StickyBar>
        <div className="flex flex-wrap items-center gap-3">
          <FormSelect value={days} onValueChange={setDays} options={DAY_OPTIONS} className="w-[200px] max-lg:hidden" />
          <span className="text-gray-500">
            {sinceText ? `เริ่มเก็บสถิติ ${sinceText}` : 'เพิ่งเริ่มเก็บสถิติ'} · เปิดหน้าทั้งหมด {formatNumber(data?.totalViews ?? 0)} ครั้ง
          </span>
        </div>

        <ChartCard className="report-card"
          title="การใช้งานแต่ละเมนู"
          description="นับทุกครั้งที่เปิดหน้า (เปิดหน้าเดิมซ้ำภายใน 30 วินาทีไม่นับ) · หน้าย่อย เช่น รายละเอียดนักเรียน นับรวมกับเมนูหลัก · เมนูที่ไม่มีในตาราง = ไม่มีใครเปิดเลยในช่วงนี้"
          contentClassName="overflow-x-auto"
        >
            {!data?.menus.length ? (
              <EmptyState icon={Activity} title="ยังไม่มีข้อมูล" description="ระบบเพิ่งเริ่มเก็บสถิติ ลองกลับมาดูอีก 1–2 สัปดาห์" />
            ) : (
              <ReportTable
                storageKey="rpt-usage-menus" columns={menuColumns} data={data.menus} getRowId={(m) => m.key} hideFooter
                phone={{
                  title: (m) => m.menu,
                  note: (m) => <><span className="num">{m.users}</span> คน · ล่าสุด {ago(m.lastAt)}</>,
                  value: (m) => <><span className="num">{formatNumber(m.views)}</span> ครั้ง</>,
                  hide: ['menu', 'views', 'users', 'lastAt'],
                  limit: 15,
                }}
              />
            )}
        </ChartCard>

        <ChartCard className="report-card" title="การใช้งานรายคน" contentClassName="overflow-x-auto">
            {!data?.users.length ? (
              <EmptyState icon={Activity} title="ยังไม่มีข้อมูล" />
            ) : (
              <ReportTable
                storageKey="rpt-usage-users" columns={userColumns} data={data.users} getRowId={(u) => u.id ?? 'unknown'} hideFooter
                phone={{
                  title: (u) => u.name || 'ไม่ทราบชื่อ',
                  note: (u) => <>{(u.role && ROLE_LABEL[u.role]) || u.role || '—'} · ล่าสุด {ago(u.lastAt)}</>,
                  value: (u) => <><span className="num">{formatNumber(u.views)}</span> ครั้ง</>,
                  hide: ['name', 'role', 'views', 'lastAt'],
                }}
              />
            )}
        </ChartCard>
      </div>
    </div>
  )
}
