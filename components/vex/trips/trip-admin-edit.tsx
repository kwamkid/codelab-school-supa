'use client'

// Admin block under one family: where each traveller sleeps (room note), money adjustments
// (kids with the coach share a room → who pays what, discounts) and an internal note.
// PATCH /api/admin/vex/trips/<id> → server re-prices the family's total.

import { useState } from 'react'
import { toast } from 'sonner'
import { Plus, Save, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { NumberInput } from '@/components/ui/number-input'
import { authFetch } from '@/lib/auth-fetch'
import type { TripAdjustment } from '@/lib/vex/trip-types'
import type { AdminRegistration } from './trip-registrations'

const KIND_LABEL = { kid: 'นักเรียน', adult: 'ผู้ใหญ่', child: 'ผู้ติดตามเด็ก' } as const

export function TripAdminEdit({ tripId, reg, onSaved }: { tripId: string; reg: AdminRegistration; onSaved: () => void }) {
  const [adj, setAdj] = useState<TripAdjustment[]>(reg.adjustments || [])
  const [note, setNote] = useState(reg.admin_note || '')
  const [rooms, setRooms] = useState<Record<string, string>>(Object.fromEntries(reg.travelers.map((t) => [t.id!, t.room_note || ''])))
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      const res = await authFetch(`/api/admin/vex/trips/${tripId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationId: reg.id, adjustments: adj, admin_note: note, roomNotes: rooms }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success('บันทึกแล้ว · คำนวณยอดใหม่แล้ว')
      onSaved()
    } catch (e: any) {
      toast.error(e?.message || 'บันทึกไม่สำเร็จ')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-dashed border-gray-300 bg-white p-4">
      <h4 className="font-semibold">ทีมงานจัดการ (ผู้ปกครองไม่เห็นหมายเหตุภายใน)</h4>
      <div className="space-y-2">
        <Label className="text-base">นอนห้องไหน / กับใคร</Label>
        {reg.travelers.map((t) => (
          <div key={t.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-2">
            <span className="truncate">{t.studentName || t.passport_name} <span className="text-gray-500">· {KIND_LABEL[t.kind]}</span></span>
            <Input value={rooms[t.id!] || ''} onChange={(e) => setRooms((m) => ({ ...m, [t.id!]: e.target.value }))} placeholder="เช่น ห้อง 302 กับครูเอ" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <Label className="text-base">ปรับยอด (บาท · ติดลบ = ส่วนลด)</Label>
        {adj.map((a, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_9rem_auto] gap-2">
            <Input value={a.label} onChange={(e) => setAdj((xs) => xs.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} placeholder="ค่าห้องพักกับครู 5 คืน" />
            <NumberInput value={a.amount} onValueChange={(v) => setAdj((xs) => xs.map((x, k) => (k === i ? { ...x, amount: v || 0 } : x)))} suffix="฿" />
            <Button variant="ghost" size="icon" onClick={() => setAdj((xs) => xs.filter((_, k) => k !== i))} aria-label="ลบ"><Trash2 className="h-5 w-5 text-red-500" /></Button>
          </div>
        ))}
        <Button variant="outline" onClick={() => setAdj((xs) => [...xs, { label: '', amount: 0 }])}><Plus className="h-5 w-5 mr-1" />เพิ่มรายการปรับยอด</Button>
      </div>
      <div className="space-y-1">
        <Label className="text-base">หมายเหตุภายใน</Label>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </div>
      <Button onClick={save} disabled={busy}><Save className="h-5 w-5 mr-1" />{busy ? 'กำลังบันทึก…' : 'บันทึก'}</Button>
    </div>
  )
}
