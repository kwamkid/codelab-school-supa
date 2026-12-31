'use client'

// Colour button of the 3D builder: paints what is selected or in hand. Colours live in PART_COLORS.

import { Ban, Circle, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip } from '@/components/ui/tooltip'
import { PART_COLORS, type PartColor } from '@/lib/vex/parts'

export function ColorPicker({ icon: Icon, value, disabled, onPick }: { icon: LucideIcon; value: PartColor | 'mixed' | null; disabled?: boolean; onPick: (c?: PartColor) => void }) {
  return (
    <Popover>
      <Tooltip label={disabled ? 'ชิ้นนี้มีหลายสีในตัว เปลี่ยนสีไม่ได้' : 'ใส่สี'} box="inline-flex">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="ใส่สี" disabled={disabled}><Icon className="size-5" /></Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent side="top" sideOffset={12} className="w-auto p-2" aria-label="เลือกสี">
        <div className="swatches">
          <Tooltip label="สีเดิมของชิ้น" box="inline-flex">
            <button type="button" className="swatch" aria-label="สีเดิมของชิ้น" aria-pressed={value === null} onClick={() => onPick(undefined)}><Ban className="!stroke-muted-foreground" /></button>
          </Tooltip>
          {(Object.keys(PART_COLORS) as PartColor[]).map((c) => (
            <Tooltip key={c} label={PART_COLORS[c].th} box="inline-flex">
              <button type="button" className="swatch" aria-label={PART_COLORS[c].th} aria-pressed={value === c} onClick={() => onPick(c)}>
                <Circle fill={PART_COLORS[c].hex} />
              </button>
            </Tooltip>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
