'use client'

// Dialogs of the 3D builder: name a model · open a saved one · list the parts it needs.

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SectionLoading } from '@/components/ui/loading'
import { RowAction } from '@/components/ui/row-actions'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { formatNumber, thaiDateTimeLabel } from '@/lib/format'
import type { BuildRow, PlacedPart, VexPart } from '@/lib/vex/parts'
import { PartPicture } from '../parts/part-tile'

export function NameDialog({ open, initial, saving, onClose, onSave }: { open: boolean; initial: string; saving: boolean; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial)
  useEffect(() => { if (open) setName(initial) }, [open, initial])
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>บันทึกโมเดล</DialogTitle>
          <DialogDescription className="text-base">ทุกคนในทีมงานเปิดดูโมเดลนี้ได้</DialogDescription>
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

export function OpenDialog({ open, onClose, onOpen, onDeleted }: { open: boolean; onClose: () => void; onOpen: (id: string) => void; onDeleted: (id: string) => void }) {
  const { data, loading, reload } = useAdminJson<{ builds: BuildRow[] }>(open ? '/api/admin/vex/builds' : null)
  const remove = async (b: BuildRow) => {
    const res = await authFetch(`/api/admin/vex/builds/${b.id}`, { method: 'DELETE' })
    if (!res.ok) {
      toast.error((await res.json().catch(() => ({}))).error || 'ลบไม่สำเร็จ')
      return
    }
    toast.success('ลบโมเดลแล้ว')
    onDeleted(b.id)
    reload()
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>เปิดโมเดล</DialogTitle>
          <DialogDescription className="text-base">โมเดลที่ทีมงานบันทึกไว้</DialogDescription>
        </DialogHeader>
        {loading && !data ? <SectionLoading /> : !data?.builds.length ? (
          <EmptyState icon={FolderOpen} title="ยังไม่มีโมเดลที่บันทึกไว้" />
        ) : (
          <div className="pick-list">
            {data.builds.map((b) => (
              <div key={b.id} className="flex items-center gap-1 pr-2">
                <button type="button" className="press-flat pick-row min-w-0 flex-1" onClick={() => onOpen(b.id)}>
                  <span className="min-w-0 text-left">
                    <span className="block truncate text-base font-medium">{b.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {formatNumber(b.part_count)} ชิ้น · {b.created_by_name ?? 'ทีมงาน'} · {thaiDateTimeLabel(b.updated_at)}
                    </span>
                  </span>
                </button>
                {b.canEdit && (
                  <RowAction kind="delete" onClick={() => remove(b)} confirm={{ title: `ลบโมเดล “${b.name}”?`, description: 'ลบแล้วกู้คืนไม่ได้', destructive: true, confirmText: 'ลบ' }} />
                )}
              </div>
            ))}
          </div>
        )}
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
