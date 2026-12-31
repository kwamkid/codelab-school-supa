'use client'

// Dialogs of the 3D builder: name a model · list the parts it needs.

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatNumber } from '@/lib/format'
import type { PlacedPart, VexPart } from '@/lib/vex/parts'
import { PartPicture } from '../parts/part-tile'

export function NameDialog({ open, rename, initial, saving, onClose, onSave }: { open: boolean; /** only the name changes */ rename?: boolean; initial: string; saving: boolean; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial)
  useEffect(() => { if (open) setName(initial) }, [open, initial])
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{rename ? 'เปลี่ยนชื่อโมเดล' : 'บันทึกโมเดล'}</DialogTitle>
          <DialogDescription className="text-base">{rename ? 'ตัวโมเดลไม่เปลี่ยน' : 'ทุกคนในทีมงานเปิดดูโมเดลนี้ได้'}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (name.trim() && !saving) onSave(name.trim()) }}>
          <div className="space-y-2">
            <Label htmlFor="build-name">ชื่อโมเดล</Label>
            <Input id="build-name" value={name} maxLength={120} autoComplete="off" onChange={(e) => setName(e.target.value)} placeholder="เช่น แขนยกคาบที่ 5" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>ยกเลิก</Button>
            <Button type="submit" disabled={!name.trim() || saving}>{saving ? 'กำลังบันทึก...' : 'บันทึก'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function PartsListDialog({ open, parts, catalog, onClose }: { open: boolean; parts: PlacedPart[]; catalog: Map<string, VexPart>; onClose: () => void }) {
  const rows = useMemo(() => {
    const n = new Map<string, number>()
    parts.forEach((p) => n.set(p.id, (n.get(p.id) ?? 0) + 1))
    return Array.from(n, ([id, count]) => ({ part: catalog.get(id), count }))
      .filter((r): r is { part: VexPart; count: number } => !!r.part)
      .sort((a, b) => b.count - a.count || a.part.name.localeCompare(b.part.name))
  }, [parts, catalog])
  const text = rows.map((r) => `${r.count} x ${r.part.name} (${r.part.pn})`).join('\n')
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>ชิ้นส่วนที่ใช้</DialogTitle>
          <DialogDescription className="text-base">{formatNumber(parts.length)} ชิ้น จาก {formatNumber(rows.length)} แบบ</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {rows.map(({ part, count }) => (
            <li key={part.id} className="flex items-center gap-3">
              <PartPicture part={part} small />
              <span className="min-w-0 flex-1">
                <span className="block text-base">{part.name}</span>
                <span className="block text-sm text-muted-foreground">{part.pn}</span>
              </span>
              <span className="num text-lg font-semibold">×{count}</span>
            </li>
          ))}
        </ul>
        {rows.length > 0 && <DialogFooter><CopyButton text={text} label="คัดลอกรายการ" /></DialogFooter>}
      </DialogContent>
    </Dialog>
  )
}
