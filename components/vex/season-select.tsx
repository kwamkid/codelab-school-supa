'use client'

// VEX season picker for admin lists (teams · events · EN Submit). Seasons come from the
// list API (`seasons` in /api/admin/vex/teams|events); the current one is marked.
// Parents never see seasons — the portal only shows the current season.

import { FormSelect } from '@/components/ui/form-select'

export interface SeasonOption { code: string; name: string; current: boolean }

export function SeasonSelect({ seasons, value, onChange, className = 'w-56' }: { seasons: SeasonOption[]; value: string; onChange: (code: string) => void; className?: string }) {
  return (
    <FormSelect
      value={value}
      onValueChange={onChange}
      options={seasons.map((s) => ({ value: s.code, label: `ซีซั่น ${s.code}${s.current ? ' (ปัจจุบัน)' : ''}` }))}
      placeholder="ซีซั่นปัจจุบัน"
      className={className}
    />
  )
}

/** the current season's code from a seasons list ('' when unknown) */
export const currentSeasonCode = (seasons: SeasonOption[]) => seasons.find((s) => s.current)?.code || ''
