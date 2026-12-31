'use client'

// Courses of the family for the parent app (home, course page, family page): one cached payload,
// shown at once and refreshed silently. A failure keeps the old data and never blocks the page.

import { useCallback, useEffect, useState } from 'react'
import { useLiff } from '@/components/liff/liff-provider'
import { liffFetch } from '@/lib/line/liff-fetch'
import { getLiffCache, setLiffCache } from '@/lib/line/liff-cache'
import { useRefreshPart } from '@/hooks/usePageRefresh'
import type { FamilyCoursesData } from '@/lib/supabase/services/liff-courses'

export function useFamilyCourses(enabled = true) {
  const { profile, isLoading } = useLiff()
  const userId = profile?.userId
  const key = userId ? `courses:${userId}` : null
  const [data, setData] = useState<FamilyCoursesData | null>(() => (key ? getLiffCache<FamilyCoursesData>(key) ?? null : null))
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    if (!userId || !key) return
    try {
      const { courses, branches, works } = await liffFetch<FamilyCoursesData>('/api/liff/courses', { lineUserId: userId })
      const next = { courses: courses || [], branches: branches || [], works: works || [] }
      setLiffCache(key, next)
      setData(next)
      setFailed(false)
    } catch (e) {
      console.error('[courses] load error', e)
      setFailed(true)
    }
  }, [userId, key])

  useEffect(() => {
    if (isLoading || !enabled || !userId || !key) return
    const cached = getLiffCache<FamilyCoursesData>(key)
    if (cached) setData(cached)
    load()
  }, [isLoading, enabled, userId, key, load])
  useRefreshPart(load)

  return { data, failed }
}
