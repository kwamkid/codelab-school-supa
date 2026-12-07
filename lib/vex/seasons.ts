// lib/vex/seasons.ts
// VEX seasons (vex.seasons). A team number is valid for ONE season — reused after that
// season's VEX Worlds. New season = create the teams again (old ones stay in their season).
// Server-only (service role).

import { vexDb } from '@/lib/vex/supabase'

export interface VexSeason { code: string; name: string; starts_on: string; worlds_end: string | null; current: boolean }

/** Seasons newest first, `current` = vex.current_season() (Bangkok today). */
export async function listSeasons(): Promise<VexSeason[]> {
  const db = vexDb()
  const [{ data: cur }, { data, error }] = await Promise.all([
    db.rpc('current_season'),
    db.from('seasons').select('code, name, starts_on, worlds_end').order('starts_on', { ascending: false }),
  ])
  if (error) throw new Error(error.message)
  return ((data || []) as any[]).map((r) => ({ ...r, current: r.code === cur }))
}
