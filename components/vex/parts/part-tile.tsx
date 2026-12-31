'use client'

import { Box } from 'lucide-react'
import { usePartThumb } from '@/lib/vex/part-files'
import type { VexPart } from '@/lib/vex/parts'
import { cn } from '@/lib/utils'

export function PartPicture({ part, small }: { part: VexPart; small?: boolean }) {
  const url = usePartThumb(part.id)
  return (
    <span className={cn('part-pic', small && 'part-pic-sm')}>
      {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : <Box className="size-6" />}
    </span>
  )
}

export function PartTile({ part, compact, active, onPick }: { part: VexPart; compact?: boolean; active?: boolean; onPick: (part: VexPart) => void }) {
  return (
    <button type="button" aria-pressed={active} onClick={() => onPick(part)} className={cn('part-tile press-flat', compact && 'part-tile-compact')}>
      <PartPicture part={part} />
      <span className="part-name">{part.name}</span>
      {!compact && <span className="text-sm text-muted-foreground">{part.pn}</span>}
    </button>
  )
}
