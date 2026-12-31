'use client'

// Children of this family who may use the VEX 3D builder, with their code + PIN (made by us).
// Read once when the app opens, again each time the "เพิ่มเติม" sheet opens (the other parent may have changed a PIN).

import { useCallback, useEffect, useState } from 'react'
import { useLiff } from '@/components/liff/liff-provider'
import { getLiffCache, setLiffCache } from '@/lib/line/liff-cache'
import { liffFetch } from '@/lib/line/liff-fetch'
import type { BuilderKid } from '@/lib/supabase/services/liff-vex-builder'

const API = '/api/liff/vex-builder'
const cacheKey = (userId: string) => `vex-builder-pin:${userId}`

export function useBuilderKids() {
  const { profile, isLoading } = useLiff()
  const userId = profile?.userId
  const [kids, setKids] = useState<BuilderKid[]>(() => (userId && getLiffCache<BuilderKid[]>(cacheKey(userId))) || [])

  const ask = useCallback(async (body: object) => {
    const res = await liffFetch<{ kids: BuilderKid[] }>(API, { lineUserId: userId, ...body })
    if (userId) setLiffCache(cacheKey(userId), res.kids)
    setKids(res.kids)
  }, [userId])
  const load = useCallback(async () => {
    if (isLoading || !userId) return
    try {
      await ask({ action: 'data' })
    } catch (e) {
      console.error('[vex-builder] load error', e) // the rest of the menu does not depend on it
    }
  }, [isLoading, userId, ask])
  useEffect(() => { load() }, [load])

  const renew = useCallback((studentId: string) => ask({ action: 'renew', studentId }), [ask])
  return { kids, load, renew }
}
