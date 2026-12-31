'use client'

// LIFF ตารางเรียน + แจ้งลา — the page body is components/liff/schedule/schedule-view.tsx (shared with
// the admin test page app/form-test/leave); this wrapper does the LINE login + /api/liff/* calls.

import { useCallback, useEffect } from 'react'
import { useLiff } from '@/components/liff/liff-provider'
import { liffFetch } from '@/lib/line/liff-fetch'
import { ProfileButton } from '@/components/liff/profile-button'
import { ScheduleView } from '@/components/liff/schedule/schedule-view'

export default function SchedulePage() {
  const { profile, isLoggedIn, isLoading: liffLoading, liff } = useLiff()

  // Check authentication
  useEffect(() => {
    if (!liffLoading && !isLoggedIn && liff) {
      console.log('[SchedulePage] Not logged in, redirecting...')
      liff.login({ redirectUri: window.location.href })
    }
  }, [liffLoading, isLoggedIn, liff])

  // Server routes (service role + verified LINE ID token; lineUserId = fallback when the token can't be verified)
  const call = useCallback(
    (route: string, body: Record<string, any>) => liffFetch(`/api/liff/${route}`, { lineUserId: profile?.userId, ...body }),
    [profile?.userId]
  )

  return <ScheduleView headerAction={<ProfileButton />} call={call} userKey={!liffLoading && isLoggedIn ? profile?.userId ?? null : null} />
}
