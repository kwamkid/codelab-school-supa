'use client'

// VEX team data of the family (GET team / practices / matches of each kid) — one cached payload
// shared by the VEX tab and the team block on the home page.

import { useCallback, useEffect, useState } from 'react'
import { useLiff } from '@/components/liff/liff-provider'
import { liffFetch } from '@/lib/line/liff-fetch'
import { getLiffCache, setLiffCache } from '@/lib/line/liff-cache'
import { useRefreshPart } from '@/hooks/usePageRefresh'
import type { TeamData } from '@/lib/vex/team-view'

const CACHE_KEY = 'team-data'

export function useTeamData(enabled = true) {
  const { profile, isLoading } = useLiff()
  const [data, setData] = useState<TeamData | null>(() => getLiffCache<TeamData>(CACHE_KEY) ?? null)
  const [loading, setLoading] = useState(!data)

  const load = useCallback(async () => {
    if (!profile?.userId || !enabled) return
    try {
      const res = await liffFetch('/api/liff/team', { lineUserId: profile.userId, action: 'data' })
      if (res?.success) {
        const next: TeamData = { members: res.members || [], parentId: res.parentId ?? null }
        setLiffCache(CACHE_KEY, next)
        setData(next)
      }
    } catch (e) {
      console.error('[team] load failed', e)
    } finally {
      setLoading(false)
    }
  }, [profile?.userId, enabled])

  useEffect(() => { if (!isLoading) load() }, [isLoading, load])
  useRefreshPart(load)

  return { data, setData, loading, reload: load }
}
