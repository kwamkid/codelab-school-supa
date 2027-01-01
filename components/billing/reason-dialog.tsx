'use client'

// Ask for a reason before something that cannot be undone (void a bill, cancel a payment).

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/form-layout'
import { Textarea } from '@/components/ui/textarea'

export interface ReasonRequest { title: string; description: string; confirmText: string; onConfirm: (reason: string) => Promise<void> }

export function ReasonDialog({ request, onClose }: { request: ReasonRequest | null; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const close = () => { if (!busy) { setReason(''); onClose() } }
  const submit = async () => {
    if (!request || busy || !reason.trim()) return
    setBusy(true)
    try {
      await request.onConfirm(reason.trim())
      setReason('')
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'ทำรายการไม่สำเร็จ')
    } finally { setBusy(false) }
  }

  return (
    <Dialog open={!!request} onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{request?.title}</DialogTitle>
          <DialogDescription className="text-base">{request?.description}</DialogDescription>
        </DialogHeader>
        <Field label="เหตุผล" required>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} placeholder="เช่น ลงยอดผิด" />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={busy}>ไม่ยกเลิก</Button>
          <Button variant="destructive" onClick={submit} disabled={busy || !reason.trim()}>{request?.confirmText}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
