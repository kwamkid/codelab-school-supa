// lib/vex/hub-link.ts — address of VEX Hub (project vex-scout) with the teams to follow in it, so parents
// and coaches never look up a team number: https://vex.codelabthailand.com/?iq=2999A,2999C&v5=2989A
// VEX Hub reads it in src/lib/team-link.ts (adds them to the teams kept on that device).

import type { Level } from '@/lib/vex/types'

export const VEX_HUB_URL = 'https://vex.codelabthailand.com'

export interface HubTeam {
  team_number: string
  level: Level
}

export function vexHubLink(teams: HubTeam[]): string {
  const url = new URL(VEX_HUB_URL)
  for (const key of ['iq', 'v5'] as const) {
    const numbers = Array.from(new Set(teams.filter((t) => t.level.startsWith(key)).map((t) => t.team_number.trim().toUpperCase())))
    if (numbers.length) url.searchParams.set(key, numbers.join(','))
  }
  return url.toString()
}
