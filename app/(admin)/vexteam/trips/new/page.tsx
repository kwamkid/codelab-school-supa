'use client'

// VEX Team → ทริปต่างประเทศ → สร้างทริปใหม่
// Empty form; nothing is written until the admin presses บันทึก (owner 2026-12-08).

import { useRouter } from 'next/navigation'
import { Plane } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { RoleGate } from '@/components/auth/role-gate'
import { TripSettingsForm } from '@/components/vex/trips/trip-settings-form'
import { bangkokIso, bangkokToday, addDaysYmd } from '@/lib/format'
import type { TripConfig } from '@/lib/vex/trip-types'

const emptyTrip = (): TripConfig => ({
  id: '', name: '', season: '', country_code: null, city: null, levels: [], date_start: null, date_end: null,
  deadline: bangkokIso(addDaysYmd(bangkokToday(), 14)), is_open: true, info_html: null,
  coach_fee_per_kid: 0, currency: 'THB', fx_rate: 1, vat_mode: 'exclusive', markup_percent: 0, markup_per_family: 0,
  venue_name: null, venue_lat: null, venue_lng: null, notices: null, refund_terms: null,
  created_at: '', updated_at: '', hotels: [], transfers: [], items: [],
})

function NewTrip() {
  const router = useRouter()
  return (
    <div className="p-4 sm:p-6">
      <PageHeader title="สร้างทริปใหม่" description="กรอกแล้วกดบันทึก — ยังไม่กดบันทึก = ยังไม่สร้าง" icon={Plane} iconColor="text-red-500" backHref="/vexteam/trips" />
      <TripSettingsForm trip={emptyTrip()} onSaved={(id) => router.replace(`/vexteam/trips/${id}?tab=settings`)} />
    </div>
  )
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <NewTrip />
    </RoleGate>
  )
}
