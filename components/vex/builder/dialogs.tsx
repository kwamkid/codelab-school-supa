'use client'

// Dialogs of the 3D builder: name a model · list the parts it needs.

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { isStudentBuilder } from '@/lib/vex/builder-api'
import { formatNumber } from '@/lib/format'
import { LINES } from '@/lib/vex/lines'
import type { PlacedPart, VexPart } from '@/lib/vex/parts'
import { tr } from '@/lib/i18n'
import { PartPicture } from '../parts/part-tile'

export function NameDialog({ open, rename, initial, saving, onClose, onSave }: { open: boolean; /** only the name changes */ rename?: boolean; initial: string; saving: boolean; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial)
  useEffect(() => { if (open) setName(initial) }, [open, initial])
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{rename ? tr('เปลี่ยนชื่อโมเดล') : tr('บันทึกโมเดล')}</DialogTitle>
          <DialogDescription className="text-base">{rename ? tr('ตัวโมเดลไม่เปลี่ยน') : isStudentBuilder() ? tr('เก็บไว้ในงานของฉัน') : tr('เก็บไว้ในงานของฉัน อยากให้คนอื่นใช้ กดเผยแพร่ที่หน้าแรก')}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (name.trim() && !saving) onSave(name.trim()) }}>
          <div className="space-y-2">
            <Label htmlFor="build-name">{tr('ชื่อโมเดล')}</Label>
            <Input id="build-name" value={name} maxLength={120} autoComplete="off" onChange={(e) => setName(e.target.value)} placeholder={tr('เช่น แขนยกคาบที่ 5')} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>{tr('ยกเลิก')}</Button>
            <Button type="submit" disabled={!name.trim() || saving}>{saving ? tr('กำลังบันทึก...') : tr('บันทึก')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Why a student's model does not go into the centre: the child reads it. */
export function ReasonDialog({ open, saving, onClose, onSend }: { open: boolean; saving: boolean; onClose: () => void; onSend: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  useEffect(() => { if (open) setReason('') }, [open])
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr('ยังไม่ให้เข้าส่วนกลาง')}</DialogTitle>
          <DialogDescription className="text-base">{tr('เด็กจะเห็นข้อความนี้ แก้แล้วส่งใหม่ได้')}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (reason.trim() && !saving) onSend(reason.trim()) }}>
          <div className="space-y-2">
            <Label htmlFor="reason">{tr('ต้องแก้อะไร')}</Label>
            <Textarea id="reason" value={reason} maxLength={300} rows={3} onChange={(e) => setReason(e.target.value)} placeholder={tr('เช่น ล้อหลังยังไม่ได้ใส่เพลา')} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>{tr('ยกเลิก')}</Button>
            <Button type="submit" disabled={!reason.trim() || saving}>{saving ? tr('กำลังส่ง...') : tr('ส่งกลับให้เด็ก')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Picture, name and how many, one part per row */
export function PartRows({ rows }: { rows: { part: VexPart; count: number }[] }) {
  return (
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
  )
}

export interface LineRow {
  id: string
  from: string
  to: string
  need: number
  stock: number | null
}
/** "ยาว 430 มม. ใช้สาย 600 มม." */
export function lineText({ id, need, stock }: Pick<LineRow, 'id' | 'need' | 'stock'>) {
  const { stock: sold } = LINES[id]
  return tr('ยาว {0} มม. {1}', formatNumber(need), stock ? tr('ใช้สาย {0} มม.', formatNumber(stock)) : sold.length ? tr('ยาวกว่าสายสำเร็จรูป ต้องทำสายเอง') : LINES[id].kind === 'air' ? tr('ตัดสายตามนี้') : '').trim()
}

export function PartsListDialog({ open, parts, lines, catalog, onClose }: { open: boolean; parts: PlacedPart[]; lines: LineRow[]; catalog: Map<string, VexPart>; onClose: () => void }) {
  const rows = useMemo(() => {
    const n = new Map<string, number>()
    parts.forEach((p) => n.set(p.id, (n.get(p.id) ?? 0) + 1))
    return Array.from(n, ([id, count]) => ({ part: catalog.get(id), count }))
      .filter((r): r is { part: VexPart; count: number } => !!r.part)
      .sort((a, b) => b.count - a.count || a.part.name.localeCompare(b.part.name))
  }, [parts, catalog])
  const text = [
    ...rows.map((r) => `${r.count} x ${r.part.name}${r.part.pn ? ` (${r.part.pn})` : ''}`),
    ...lines.map((l) => `${LINES[l.id].label}: ${l.from} → ${l.to}: ${lineText(l)}`),
  ].join('\n')
  const totals = Object.keys(LINES).map((id) => ({ id, mm: lines.filter((l) => l.id === id).reduce((sum, l) => sum + l.need, 0) })).filter((t) => t.mm)
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr('ชิ้นส่วนที่ใช้')}</DialogTitle>
          <DialogDescription className="text-base">{tr('{0} ชิ้น จาก {1} แบบ', formatNumber(parts.length), formatNumber(rows.length))}</DialogDescription>
        </DialogHeader>
        <PartRows rows={rows} />
        {lines.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-base font-semibold">{tr('ความยาวสาย')}</h3>
            <ul className="space-y-2">
              {lines.map((l, i) => (
                <li key={i} className="text-base">
                  <span className="block">{l.from} → {l.to}</span>
                  <span className="block text-muted-foreground">{LINES[l.id].label} · {lineText(l)}</span>
                </li>
              ))}
            </ul>
            <p className="text-base font-semibold">{totals.map((t) => tr('{0} รวม {1} มม.', LINES[t.id].label, formatNumber(t.mm))).join(' · ')}</p>
          </div>
        )}
        {rows.length > 0 && <DialogFooter><CopyButton text={text} label={tr('คัดลอกรายการ')} /></DialogFooter>}
      </DialogContent>
    </Dialog>
  )
}
