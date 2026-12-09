'use client'

// Parent LIFF host of the overseas trip form — the form itself is components/vex/trips/trip-form.tsx
// (shared with the admin test page /vexteam/trips/[id]/test).

import { useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useLiff } from '@/components/liff/liff-provider'
import { liffFetch } from '@/lib/line/liff-fetch'
import { TripForm, type TripData } from '@/components/vex/trips/trip-form'

export default function TripFormPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { profile, isLoading } = useLiff()
  const call = useCallback(
    (body: any) => liffFetch<TripData & { success: boolean }>('/api/liff/trip', { lineUserId: profile?.userId, tripId: id, ...body }),
    [profile?.userId, id],
  )
  return <TripForm call={call} ready={!isLoading && !!profile?.userId} onBack={() => router.push('/liff')} />
}
