'use client'

// Admin "ทดลองกรอกฟอร์ม" frame — the ONE way to try a parent form from the admin app (owner 2026-12-10).
// Renders the form's own component inside a phone-width LIFF-styled frame with a test banner and a
// "ล้างข้อมูลทดสอบ" button. Server side + the full checklist: lib/server/form-test.ts.

import { useState } from 'react'
import { FlaskConical, Monitor, Smartphone, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'

export function FormTestFrame({
  children,
  onClear,
  note,
}: {
  /** the parent form component, fed with a test `call` */
  children: React.ReactNode
  /** delete this form's test rows; resolves to how many were removed */
  onClear?: () => Promise<number>
  /** one extra line under the banner (e.g. what the sample family is) */
  note?: React.ReactNode
}) {
  const confirm = useConfirm()
  const [device, setDevice] = useState<'mobile' | 'desktop'>('mobile')
  const [busy, setBusy] = useState(false)
  /** bumped after a clear → the form remounts and reloads empty */
  const [round, setRound] = useState(0)

  const clear = async () => {
    if (!onClear) return
    if (!(await confirm({ title: 'ล้างข้อมูลทดสอบทั้งหมดของฟอร์มนี้?', description: 'ลบเฉพาะรายการที่กรอกจากโหมดทดลอง ข้อมูลจริงของผู้ปกครองไม่ถูกแตะ', destructive: true }))) return
    setBusy(true)
    try {
      const n = await onClear()
      toast.success(n ? `ลบข้อมูลทดสอบ ${n} รายการแล้ว` : 'ไม่มีข้อมูลทดสอบ')
      setRound((r) => r + 1)
    } catch (e: any) {
      toast.error(e?.message || 'ล้างไม่สำเร็จ')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4 text-base">
      <div className="form-test-banner">
        <FlaskConical className="h-5 w-5 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="font-semibold">โหมดทดลอง — ฟอร์มเดียวกับที่ผู้ปกครองเห็น</p>
          <p>กรอก ส่ง แนบสลิปได้จริง ข้อมูลติดป้าย "ทดสอบ" แยกจากของจริง ไม่นับในยอดและตัวเลข{note ? <> · {note}</> : null}</p>
        </div>
        <div className="form-test-devices">
          <Button type="button" variant={device === 'mobile' ? 'secondary' : 'ghost'} size="sm" onClick={() => setDevice('mobile')}><Smartphone className="h-4 w-4" />มือถือ</Button>
          <Button type="button" variant={device === 'desktop' ? 'secondary' : 'ghost'} size="sm" onClick={() => setDevice('desktop')}><Monitor className="h-4 w-4" />คอมพิวเตอร์</Button>
        </div>
        {onClear && (
          <Button type="button" variant="outline" onClick={clear} disabled={busy}><Trash2 className="h-4 w-4" />ล้างข้อมูลทดสอบ</Button>
        )}
      </div>
      <div className="form-test-stage">
        <div className={cn('liff-theme form-test-device', device === 'mobile' && 'is-mobile')} key={round}>{children}</div>
      </div>
    </div>
  )
}
