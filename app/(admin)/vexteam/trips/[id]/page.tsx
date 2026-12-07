'use client'

// VEX Team → ทริปต่างประเทศ → ทริปเดียว
// แท็บ: ผู้ลงทะเบียน (ใครเลือกอะไร + ตรวจสลิป/คืนเงิน) · สรุปตัวเลือก (ส่งผู้จัดงาน) · ตั้งค่าฟอร์ม

import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Plane, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { Pill } from '@/components/ui/pill'
import { PageLoading } from '@/components/ui/loading'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { RoleGate } from '@/components/auth/role-gate'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { thaiDateTimeLabel } from '@/lib/format'
import { TripLinkButton } from '@/components/vex/trips/trip-link-button'
import { TripSettingsForm } from '@/components/vex/trips/trip-settings-form'
import { TripRegistrations, type AdminRegistration } from '@/components/vex/trips/trip-registrations'
import { TripSummary } from '@/components/vex/trips/trip-summary'
import type { TripConfig } from '@/lib/vex/trip-types'

function TripDetail() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const search = useSearchParams()
  const confirm = useConfirm()
  const { data, loading, reload } = useAdminJson<{ trip: TripConfig; registrations: AdminRegistration[] }>(`/api/admin/vex/trips/${id}`)

  if (!data) return <PageLoading />
  const { trip, registrations } = data
  const closed = !trip.is_open || new Date(trip.deadline).getTime() < Date.now()
  const pending = registrations.reduce((s, r) => s + r.payments.filter((p) => p.status === 'pending').length, 0)

  const remove = async () => {
    if (!(await confirm({ title: `ลบทริป “${trip.name}”?`, description: 'ข้อมูลผู้ลงทะเบียน พาสปอร์ต และการโอนของทริปนี้จะถูกลบทั้งหมด', destructive: true, confirmText: 'ลบทริป' }))) return
    const res = await authFetch(`/api/admin/vex/trips/${id}`, { method: 'DELETE' })
    if (!res.ok) return toast.error('ลบไม่สำเร็จ')
    toast.success('ลบทริปแล้ว')
    router.push('/vexteam/trips')
  }

  return (
    <div className="p-4 sm:p-6 relative">
      <LoadingOverlay show={loading && !!data} />
      <PageHeader
        title={trip.name}
        description={`แก้ไขได้ถึง ${thaiDateTimeLabel(trip.deadline)}`}
        icon={Plane}
        iconColor="text-red-500"
        backHref="/vexteam/trips"
        badge={closed ? <Pill tone="gray">ปิดรับแล้ว</Pill> : <Pill tone="green">เปิดรับ</Pill>}
        action={
          <>
            <TripLinkButton tripId={trip.id} />
            <Button variant="ghost" size="icon" onClick={remove} aria-label="ลบทริป"><Trash2 className="h-5 w-5 text-red-500" /></Button>
          </>
        }
      />
      <Tabs defaultValue={search.get('tab') || 'registrations'}>
        <TabsList className="mb-4">
          <TabsTrigger value="registrations">ผู้ลงทะเบียน ({registrations.filter((r) => r.status === 'submitted').length}){pending > 0 ? ` · สลิป ${pending}` : ''}</TabsTrigger>
          <TabsTrigger value="summary">สรุปตัวเลือก</TabsTrigger>
          <TabsTrigger value="settings">ตั้งค่าฟอร์ม</TabsTrigger>
        </TabsList>
        <TabsContent value="registrations"><TripRegistrations trip={trip} registrations={registrations} onChanged={reload} /></TabsContent>
        <TabsContent value="summary"><TripSummary trip={trip} registrations={registrations} /></TabsContent>
        <TabsContent value="settings"><TripSettingsForm key={trip.updated_at} trip={trip} onSaved={reload} /></TabsContent>
      </Tabs>
    </div>
  )
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <TripDetail />
    </RoleGate>
  )
}
