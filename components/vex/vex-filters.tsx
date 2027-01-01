'use client'

// VEX filter rows, one look on every VEX page: program (IQ / V5) and level (ES / MS / HS).

import { Chip } from '@/components/ui/chip'
import { LevelBadge } from '@/components/vex/level-badge'
import { PROGRAM_LOGO, type Level } from '@/lib/vex/types'

type Program = keyof typeof PROGRAM_LOGO
const PROGRAMS: { value: Program; label: string }[] = [{ value: 'iq' as Program, label: 'VEX IQ' }, { value: 'v5' as Program, label: 'VEX V5' }]

export function ProgramFilter({ value, onChange }: { value: 'all' | Program; onChange: (v: 'all' | Program) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Chip soft on={value === 'all'} onClick={() => onChange('all')}>ทั้งหมด</Chip>
      {PROGRAMS.map((p) => (
        <Chip key={p.value} soft on={value === p.value} onClick={() => onChange(p.value)} aria-label={p.label}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={PROGRAM_LOGO[p.value]} alt="" className="h-6 w-auto object-contain" />
        </Chip>
      ))}
    </div>
  )
}

/** `counts` (optional) shows the number of teams after each level */
export function LevelFilter({ levels, value, onChange, allLabel, counts }: {
  levels: Level[]; value: 'all' | Level; onChange: (v: 'all' | Level) => void; allLabel: React.ReactNode; counts?: Map<Level, number>
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Chip soft on={value === 'all'} onClick={() => onChange('all')}>{allLabel}</Chip>
      {levels.map((lv) => (
        <Chip key={lv} soft on={value === lv} onClick={() => onChange(lv)}>
          <LevelBadge level={lv} className="border-0 bg-transparent p-0" />
          {counts && <span className="num text-muted-foreground">({counts.get(lv) || 0})</span>}
        </Chip>
      ))}
    </div>
  )
}
