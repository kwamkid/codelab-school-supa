'use client'

// LIFF ลาและเรียนชดเชย — the page body is components/liff/makeup/makeup-view.tsx (shared with the admin
// test page app/form-test/leave); this wrapper does the LINE login + /api/liff/* calls.

import { useCallback, useEffect } from 'react'
import { useLiff } from '@/components/liff/liff-provider'
import { liffFetch } from '@/lib/line/liff-fetch'
import { MakeupView } from '@/components/liff/makeup/makeup-view'

export default function MakeupPage() {
  const { profile, isLoggedIn, isLoading: liffLoading, liff } = useLiff()

  useEffect(() => {
    if (!liffLoading && !isLoggedIn && liff) liff.login({ redirectUri: window.location.href })
  }, [liffLoading, isLoggedIn, liff])

  // Server routes (service role + verified LINE ID token) — makeup_classes/enrollments are RLS-blocked client-side
  const call = useCallback(
    (route: string, body: Record<string, any>) => liffFetch(`/api/liff/${route}`, { lineUserId: profile?.userId, ...body }),
    [profile?.userId]
  )

  return <MakeupView call={call} userKey={!liffLoading && isLoggedIn ? profile?.userId ?? null : null} />
}
