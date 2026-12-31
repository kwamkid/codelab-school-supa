'use client'

import { memo } from 'react'
import { Box } from 'lucide-react'
import { usePartThumb } from '@/lib/vex/part-files'
import type { VexPart } from '@/lib/vex/parts'
import { cn } from '@/lib/utils'

export function PartPicture({ part, small, mini }: { part: VexPart; small?: boolean; /** one of the four on a group folder */ mini?: boolean }) {
  const url = usePartThumb(part.id)
  return (
    <span className={cn('part-pic', small && 'part-pic-sm', mini && 'part-pic-mini')}>
      {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : <Box className="size-6" />}
    </span>
  )
}

interface PartTileProps {
  part: VexPart
  /** builder tray: small picture, no part number */
  compact?: boolean
  active?: boolean
  onPick: (part: VexPart) => void
  /** the pointer is over it: a press is likely next */
  onHint?: (part: VexPart) => void
}

export const PartTile = memo(function PartTile({ part, compact, active, onPick, onHint }: PartTileProps) {
  return (
    <button type="button" aria-pressed={active} onClick={() => onPick(part)} onPointerEnter={onHint && (() => onHint(part))} className={cn('part-tile press-flat', compact && 'part-tile-compact')}>
      <PartPicture part={part} />
      <span className="part-name">{part.name}</span>
      {!compact && <span className="text-sm text-muted-foreground">{part.pn}</span>}
    </button>
  )
})
