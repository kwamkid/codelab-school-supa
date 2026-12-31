'use client'

// Does this family have a kid in a VEX team this season? (bottom tab "VEX", team block on the home page)
// The answer is remembered in localStorage and read before the first paint, so the tab bar never jumps
// from 4 to 5 tabs; the server is asked once per app open and the answer shared by every caller.

import { useEffect, useLayoutEffect, useState } from 'react'
import { useLiff } from '@/components/liff/liff-provider'
import { liffFetch } from '@/lib/line/liff-fetch'
import type { HubTeam } from '@/lib/vex/hub-link'

const HAS_TEAM_KEY = 'liff:has-team'
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect
let asked: { userId: string; answer: Promise<HubTeam[]> } | null = null

function ask(userId: string): Promise<HubTeam[]> {
  if (asked?.userId === userId) return asked.answer
  const answer = liffFetch('/api/liff/team', { lineUserId: userId, action: 'has-team' }).then((res) => {
    const teams: HubTeam[] = res?.teams ?? []
    try { window.localStorage.setItem(HAS_TEAM_KEY, teams.length ? '1' : '0') } catch { /* no storage: ask again next time */ }
    return teams
  })
  answer.catch(() => { asked = null })
  asked = { userId, answer }
  return answer
}

export function useHasTeam(): boolean {
  const { profile } = useLiff()
  const [hasTeam, setHasTeam] = useState(false)

  useIsomorphicLayoutEffect(() => {
    try {
      if (window.localStorage.getItem(HAS_TEAM_KEY) === '1') setHasTeam(true)
    } catch { /* private mode: wait for the server */ }
  }, [])

  useEffect(() => {
    if (!profile?.userId) return
    let active = true
    // a failed check keeps the remembered answer: the tab never disappears because of the network
    ask(profile.userId).then((v) => { if (active) setHasTeam(v.length > 0) }).catch(() => {})
    return () => { active = false }
  }, [profile?.userId])

  return hasTeam
}

/** Team numbers of the family's kids, for links that open on their team. Empty until known (or none). */
export function useFamilyTeams(): HubTeam[] {
  const { profile } = useLiff()
  const [teams, setTeams] = useState<HubTeam[]>([])
  useEffect(() => {
    if (!profile?.userId) return
    let active = true
    ask(profile.userId).then((v) => { if (active) setTeams(v) }).catch(() => {})
    return () => { active = false }
  }, [profile?.userId])
  return teams
}
