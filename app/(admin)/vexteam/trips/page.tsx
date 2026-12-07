'use client'

// VEX Team → ทริปต่างประเทศ
// Flow (owner 2026-12-08): สร้างฟอร์ม → คัดลอกลิงก์ → ส่งเข้าไลน์กรุ๊ป → ผู้ปกครองกรอก (LIFF)
// → ระบบรวมให้ว่าใครเลือกอะไร โอนแล้วหรือยัง. หน้านี้ = รายการทริป + ปุ่มสร้างใหม่

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Plane, Plus } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { CountryLabel } from '@/components/ui/country-flag'
import { LevelBadge } from '@/components/vex/level-badge'
import { Pill } from '@/components/ui/pill'
import { PageLoading } from '@/components/ui/loading'
import { RoleGate } from '@/components/auth/role-gate'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { bangkokParts, thaiDateLabel } from '@/lib/format'
import { TripLinkButton } from '@/components/vex/trips/trip-link-button'
import type { Trip } from '@/lib/vex/trip-types'

interface TripRow extends Trip {
  registrations: number
  paidFull: number
  pendingSlips: number
}

const isClosed = (t: TripRow) => !t.is_open || new Date(t.deadline).getTime() < Date.now()

const TRIP_COLUMNS: DataTableColumn<TripRow>[] = [
  { key: 'name', label: 'ชื่อทริป', alwaysVisible: true, defaultWidth: 220, render: (t) => <span className="font-medium text-gray-900">{t.name}</span> },
  { key: 'year', label: 'ปี', defaultWidth: 70, sortValue: (t) => t.date_start, render: (t) => <span className="num">{t.date_start ? +t.date_start.slice(0, 4) : '—'}</span> },
  { key: 'country', label: 'ประเทศ / เมือง', defaultWidth: 160, sortValue: (t) => t.country_code, render: (t) => <CountryLabel code={t.country_code} city={t.city} /> },
  {
    key: 'levels', label: 'ระดับ', defaultWidth: 140, sortable: false,
    render: (t) => (
      <div className="flex flex-wrap justify-end gap-1 md:justify-start">
        {t.levels.length ? t.levels.map((l) => <LevelBadge key={l} level={l} />) : <span className="text-gray-400">—</span>}
      </div>
    ),
  },
  {
    key: 'date', label: 'วันแข่ง', defaultWidth: 130, sortValue: (t) => t.date_start,
    render: (t) => (
      <div className="whitespace-nowrap">
        <div>{thaiDateLabel(t.date_start)}</div>
        {t.date_end && t.date_end !== t.date_start && <div className="text-gray-500">ถึง {thaiDateLabel(t.date_end)}</div>}
      </div>
    ),
  },
  {
    key: 'deadline', label: 'แก้ไขได้ถึง', defaultWidth: 130, sortValue: (t) => t.deadline,
    render: (t) => (
      <div className="whitespace-nowrap">
        <div>{thaiDateLabel(bangkokParts(t.deadline).date)}</div>
        <div className="text-gray-500">{bangkokParts(t.deadline).time} น.</div>
      </div>
    ),
  },
  { key: 'registrations', label: 'ครอบครัว', align: 'right', defaultWidth: 90, render: (t) => <span className="num">{t.registrations}</span> },
  {
    key: 'paidFull', label: 'โอนครบ', align: 'right', defaultWidth: 110,
    render: (t) => (
      <span className="num">
        {t.paidFull}
        {t.pendingSlips > 0 && <Pill tone="amber" className="ml-2">สลิป {t.pendingSlips}</Pill>}
      </span>
    ),
  },
  { key: 'status', label: 'สถานะ', defaultWidth: 100, sortValue: (t) => (isClosed(t) ? 1 : 0), render: (t) => (isClosed(t) ? <Pill tone="gray">ปิดรับแล้ว</Pill> : <Pill tone="green">เปิดรับ</Pill>) },
  { key: 'link', label: 'ลิงก์ฟอร์ม', alwaysVisible: true, stopPropagation: true, sortable: false, defaultWidth: 140, render: (t) => <TripLinkButton tripId={t.id} variant="outline" compact /> },
]

function TripsPage() {
  const router = useRouter()
  const { data, loading } = useAdminJson<{ trips: TripRow[] }>('/api/admin/vex/trips')
  const [creating, setCreating] = useState(false)

  const create = async () => {
    setCreating(true)
    try {
      const res = await authFetch('/api/admin/vex/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'ทริปแข่งต่างประเทศ (ใหม่)' }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      router.push(`/vexteam/trips/${json.id}?tab=settings`)
    } catch (e: any) {
      toast.error(e?.message || 'สร้างทริปไม่สำเร็จ')
      setCreating(false)
    }
  }

  if (loading && !data) return <PageLoading />
  const trips = data?.trips || []

  return (
    <div className="p-4 sm:p-6">
      <PageHeader
        title="ทริปต่างประเทศ"
        description="สร้างฟอร์มให้ผู้ปกครองเลือกโรงแรม รถรับส่ง อาหาร กรอกพาสปอร์ต และแจ้งโอน"
        icon={Plane}
        iconColor="text-red-500"
        action={
          <Button onClick={create} disabled={creating}>
            <Plus className="h-5 w-5 mr-1" /> สร้างทริปใหม่
          </Button>
        }
      />

      <DataTable
        storageKey="vex-trips"
        columns={TRIP_COLUMNS}
        data={trips}
        getRowId={(t) => t.id}
        onRowClick={(t) => router.push(`/vexteam/trips/${t.id}`)}
        emptyIcon={Plane}
        emptyMessage="ยังไม่มีทริป"
        emptyDescription="กด “สร้างทริปใหม่” เพื่อเริ่มทำฟอร์ม"
      />
    </div>
  )
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <TripsPage />
    </RoleGate>
  )
}
