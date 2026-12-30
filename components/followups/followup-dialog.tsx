'use client'

// components/followups/followup-dialog.tsx — save the result of a call (POST /api/admin/followups).
// Desktop = the form it always was. Phone app shell = big choices + chips, a call button, and
// "บันทึก แล้วไปคนถัดไป" which opens the next person without going back to the list.

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { authFetch } from '@/lib/auth-fetch'
import { useIsAppShell } from '@/hooks/useMediaQuery'
import { Button } from '@/components/ui/button'
import { FormSelect } from '@/components/ui/form-select'
import { Pill } from '@/components/ui/pill'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CallButton, FollowupAvatar } from '@/components/followups/parts'
import {
  KIND_META, REASONS, STATUS_META, dateTimeLabel, nameOf, refIdOf, whenLabel,
  type AnyRow, type FollowStatus, type Kind,
} from '@/components/followups/model'

const RESULTS: { value: FollowStatus; label: string }[] = [
  { value: 'contacted', label: 'คุยแล้ว' },
  { value: 'no_answer', label: 'ติดต่อไม่ได้' },
]

export function FollowupDialog({ target, next, onClose, onSaved }: {
  target: { kind: Kind; row: AnyRow } | null
  /** phone: who comes after this one (null = nobody left) */
  next: AnyRow | null
  onClose: () => void
  /** `next` is given back when the user chose "save, then the next person" */
  onSaved: (next: AnyRow | null) => void
}) {
  const isPhone = useIsAppShell()
  const [status, setStatus] = useState<FollowStatus>('contacted')
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [forKey, setForKey] = useState<string | null>(null)

  const key = target ? `${target.kind}:${refIdOf(target.kind, target.row)}` : null
  if (target && key !== forKey) {
    setForKey(key)
    setStatus(target.row.followup?.status ?? 'contacted')
    setReason(target.row.followup?.reason ?? '')
    setNote('')
  }

  // the sheet stays open when it moves to the next person → start at the top again
  useEffect(() => {
    if (key) bodyRef.current?.closest('[data-slot="dialog-content"]')?.scrollTo(0, 0)
  }, [key])

  const save = async (goNext: AnyRow | null) => {
    if (!target || busy.current) return
    if (status === 'contacted' && !reason) { toast.error('กรุณาเลือกผลการคุย'); return }
    busy.current = true
    setSaving(true)
    try {
      const res = await authFetch('/api/admin/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: target.kind,
          refId: refIdOf(target.kind, target.row),
          episode: target.row.episode,
          status,
          reason: status === 'contacted' ? reason : null,
          note,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ')
      toast.success('บันทึกแล้ว')
      window.dispatchEvent(new Event('followups-changed'))
      setForKey(null) // reopening the same person starts clean, not with the note just saved
      onSaved(goNext)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const row = target?.row
  const history = !!row?.history.length && (
    <div className="space-y-1.5">
      <Label className="text-base">ประวัติการติดต่อ</Label>
      <div className="max-h-40 overflow-y-auto space-y-1.5">
        {row.history.map((h, i) => (
          <div key={i} className="rounded-md bg-gray-50 px-3 py-2">
            <div className="flex items-center gap-2">
              <Pill tone={STATUS_META[h.status].tone}>{STATUS_META[h.status].label}</Pill>
              {h.reason && <span>{h.reason}</span>}
            </div>
            {h.note && <div className="text-gray-600 mt-1">{h.note}</div>}
            <div className="text-gray-500">{h.by ? `${h.by} · ` : ''}{dateTimeLabel(h.at)}</div>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) { setForKey(null); onClose() } }}>
      <DialogContent className="max-w-lg">
        {isPhone ? (
          <div key={key} ref={bodyRef} className="m-enter-up min-w-0 space-y-4">
            <DialogHeader className="pr-6 text-left">
              <div className="flex items-center gap-3">
                {row && <FollowupAvatar row={row} />}
                <div className="min-w-0 flex-1">
                  <DialogTitle className="break-words text-xl leading-snug">คุยกับ{row?.parentName?.trim() || 'ผู้ปกครอง'}เป็นยังไงบ้าง</DialogTitle>
                  <DialogDescription className="text-base">
                    {row && target && [nameOf(row), row.subject, whenLabel(target.kind, row)].filter(Boolean).join(' · ')}
                  </DialogDescription>
                </div>
                {row?.parentPhone && <CallButton phone={row.parentPhone} name={nameOf(row)} />}
              </div>
            </DialogHeader>

            <div role="radiogroup" aria-label="ผลการติดต่อ" className="grid grid-cols-2 gap-2">
              {RESULTS.map((r) => (
                <button key={r.value} type="button" role="radio" aria-checked={status === r.value} onClick={() => setStatus(r.value)} className="follow-result m-pressable press-flat">
                  {r.label}
                </button>
              ))}
            </div>

            {status === 'contacted' && target && (
              <div className="space-y-2">
                <Label className="text-base">ผลการคุย / สาเหตุ</Label>
                <div role="radiogroup" aria-label="ผลการคุย / สาเหตุ" className="flex flex-wrap gap-2">
                  {REASONS[target.kind].map((r) => (
                    <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)} className="follow-reason m-pressable">
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-base">หมายเหตุ</Label>
              <Textarea aria-label="หมายเหตุ" value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น จะโทรกลับวันเสาร์ / สนใจคอร์ส Python" rows={2} />
            </div>

            {history}

            <div className="form-save-bar">
              {next && <Button size="lg" variant="outline" onClick={() => save(null)} disabled={saving}>บันทึก</Button>}
              <Button size="lg" className="flex-1 px-4" onClick={() => save(next)} disabled={saving}>
                {saving ? 'กำลังบันทึก...' : next ? 'บันทึก แล้วไปคนถัดไป' : 'บันทึก'}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>บันทึกการติดต่อ — {row ? nameOf(row) : ''}</DialogTitle>
              <DialogDescription className="text-base">
                {target && KIND_META[target.kind].label} · {row?.subject}
                {row?.parentPhone && <> · <a href={`tel:${row.parentPhone}`} className="num text-blue-600 hover:underline">{row.parentPhone}</a></>}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-base">ผลการติดต่อ</Label>
                <RadioGroup value={status} onValueChange={(v) => setStatus(v as FollowStatus)} className="flex gap-6">
                  <label className="flex items-center gap-2 cursor-pointer"><RadioGroupItem value="contacted" /> ติดต่อได้ คุยแล้ว</label>
                  <label className="flex items-center gap-2 cursor-pointer"><RadioGroupItem value="no_answer" /> ติดต่อไม่ได้</label>
                </RadioGroup>
              </div>

              {status === 'contacted' && target && (
                <div className="space-y-2">
                  <Label className="text-base">ผลการคุย / สาเหตุ</Label>
                  <FormSelect value={reason} onValueChange={setReason} options={REASONS[target.kind].map((r) => ({ value: r, label: r }))} placeholder="เลือก" />
                </div>
              )}

              <div className="space-y-2">
                <Label className="text-base">หมายเหตุ</Label>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="รายละเอียดที่คุย เช่น จะโทรกลับวันเสาร์ / สนใจคอร์ส Python" rows={3} />
              </div>

              {history}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={saving}>ยกเลิก</Button>
              <Button onClick={() => save(null)} disabled={saving}>{saving ? 'กำลังบันทึก...' : 'บันทึก'}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
