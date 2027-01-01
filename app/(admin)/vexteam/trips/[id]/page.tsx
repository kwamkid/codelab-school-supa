'use client'

// VEX Team → ทริปต่างประเทศ → ทริปเดียว
// line tabs (owner 10 Dec 2026: old names were confusing): ผู้สมัคร (who picked what + slips/refunds)
// · สรุปส่งผู้จัด (counts to send the organiser) · โอนเงินต่างประเทศ (money we send abroad) · ตั้งค่าทริป

import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ClipboardList, FlaskConical, Plane, Send, Settings2, Trash2, Users } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { Pill } from '@/components/ui/pill'
import { PageLoading } from '@/components/ui/loading'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RoleGate } from '@/components/auth/role-gate'
import { useAdminJson } from '@/hooks/useAdminJson'
import { useAuth } from '@/hooks/useSupabaseAuth'
import { thaiDateTimeLabel } from '@/lib/format'
import { TripLinkButton } from '@/components/vex/trips/trip-link-button'
import { TripSettingsForm } from '@/components/vex/trips/trip-settings-form'
import { TripRegistrations, type AdminRegistration } from '@/components/vex/trips/trip-registrations'
import { TripPayouts } from '@/components/billing/trip-payouts'
import { TripSummary } from '@/components/vex/trips/trip-summary'
import { useDeleteTrip } from '@/components/vex/trips/trip-row-actions'
import type { TripConfig } from '@/lib/vex/trip-types'

function TripDetail() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const search = useSearchParams()
  const { isSuperAdmin } = useAuth()
  const deleteTrip = useDeleteTrip()
  const { data, loading, reload } = useAdminJson<{ trip: TripConfig; registrations: AdminRegistration[] }>(`/api/admin/vex/trips/${id}`)

  if (!data) return <PageLoading />
  const { trip } = data
  // test rows (admin test page) stay out of counts and the summary; the ผู้สมัคร tab lists them under their own filter
  const registrations = data.registrations.filter((r) => !r.is_test)
  const closed = !trip.is_open || new Date(trip.deadline).getTime() < Date.now()
  const pending = registrations.reduce((s, r) => s + r.payments.filter((p) => p.status === 'pending').length, 0)

  const remove = async () => {
    if (await deleteTrip(trip)) router.push('/vexteam/trips')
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
            <Button variant="outline" asChild><Link href={`/vexteam/trips/${trip.id}/test`}><FlaskConical className="h-4 w-4" />ทดลองกรอกฟอร์ม</Link></Button>
            <TripLinkButton tripId={trip.id} />
            {isSuperAdmin() && <Button variant="ghost" size="icon" onClick={remove} aria-label="ลบทริป"><Trash2 className="h-5 w-5 text-red-500" /></Button>}
          </>
        }
      />
      <Tabs defaultValue={search.get('tab') || 'registrations'}>
        <TabsList variant="line">
          <TabsTrigger value="registrations">
            <Users />ผู้สมัคร <Pill tone="gray" size="sm">{registrations.filter((r) => r.status === 'submitted').length}</Pill>
            {pending > 0 && <Pill tone="amber" size="sm">สลิปรอตรวจ {pending}</Pill>}
          </TabsTrigger>
          <TabsTrigger value="summary"><ClipboardList />สรุปส่งผู้จัด</TabsTrigger>
          <TabsTrigger value="payouts"><Send />โอนเงินต่างประเทศ</TabsTrigger>
          <TabsTrigger value="settings"><Settings2 />ตั้งค่าทริป</TabsTrigger>
        </TabsList>
        <TabsContent variant="line" value="registrations"><TripRegistrations trip={trip} registrations={data.registrations} onChanged={reload} /></TabsContent>
        <TabsContent variant="line" value="summary"><TripSummary trip={trip} registrations={registrations} /></TabsContent>
        <TabsContent variant="line" value="payouts">
          <TripPayouts trip={trip} received={data.registrations.filter((r) => !r.is_test).reduce((s, r) => s + r.balance.paid, 0)} />
        </TabsContent>
        <TabsContent variant="line" value="settings"><TripSettingsForm key={trip.updated_at} trip={trip} onSaved={() => reload()} /></TabsContent>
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
