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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CountryLabel } from '@/components/ui/country-flag'
import { LevelBadge } from '@/components/vex/level-badge'
import { Pill } from '@/components/ui/pill'
import { PageLoading } from '@/components/ui/loading'
import { EmptyState } from '@/components/ui/empty-state'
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

      {trips.length === 0 ? (
        <EmptyState icon={Plane} title="ยังไม่มีทริป" description="กด “สร้างทริปใหม่” เพื่อเริ่มทำฟอร์ม" />
      ) : (
        <div className="overflow-x-auto rounded-lg bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ชื่อทริป</TableHead>
                <TableHead>ปี</TableHead>
                <TableHead>ประเทศ / เมือง</TableHead>
                <TableHead>ระดับ</TableHead>
                <TableHead>วันแข่ง</TableHead>
                <TableHead>แก้ไขได้ถึง</TableHead>
                <TableHead className="text-right">ครอบครัว</TableHead>
                <TableHead className="text-right">โอนครบ</TableHead>
                <TableHead>สถานะ</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {trips.map((t) => {
                const closed = !t.is_open || new Date(t.deadline).getTime() < Date.now()
                return (
                  <TableRow key={t.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/vexteam/trips/${t.id}`)}>
                    <TableCell className="font-medium text-gray-900">{t.name}</TableCell>
                    <TableCell className="num">{t.date_start ? +t.date_start.slice(0, 4) : '—'}</TableCell>
                    <TableCell><CountryLabel code={t.country_code} city={t.city} /></TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {t.levels.length ? t.levels.map((l) => <LevelBadge key={l} level={l} />) : <span className="text-gray-400">—</span>}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div>{thaiDateLabel(t.date_start)}</div>
                      {t.date_end && t.date_end !== t.date_start && <div className="text-gray-500">ถึง {thaiDateLabel(t.date_end)}</div>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div>{thaiDateLabel(bangkokParts(t.deadline).date)}</div>
                      <div className="text-gray-500">{bangkokParts(t.deadline).time} น.</div>
                    </TableCell>
                    <TableCell className="text-right num">{t.registrations}</TableCell>
                    <TableCell className="text-right num">
                      {t.paidFull}
                      {t.pendingSlips > 0 && <Pill tone="amber" className="ml-2">สลิป {t.pendingSlips}</Pill>}
                    </TableCell>
                    <TableCell>{closed ? <Pill tone="gray">ปิดรับแล้ว</Pill> : <Pill tone="green">เปิดรับ</Pill>}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <TripLinkButton tripId={t.id} variant="outline" compact />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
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
