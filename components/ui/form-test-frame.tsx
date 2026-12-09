'use client'

// Admin "ทดลองกรอกฟอร์ม" frame — the ONE way to try a parent form from the admin app (owner 2026-12-10).
// Loads the form's test page (app/form-test/<form>/…, the SAME form component as the LIFF page) in an
// iframe inside a phone bezel (real 390×844 viewport → phone date-picker sheet, phone breakpoints) or a
// full-width "computer" screen, with a test banner and "ล้างข้อมูลทดสอบ". Server side + checklist:
// lib/server/form-test.ts · browser calls: lib/form-test-client.ts.

import { useEffect, useRef, useState } from 'react'
import { FlaskConical, Monitor, Smartphone, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'

export function FormTestFrame({
  src,
  onClear,
  note,
}: {
  /** the form's test page, e.g. /form-test/trip/<id> */
  src: string
  /** delete this form's test rows; resolves to how many were removed */
  onClear?: () => Promise<number>
  /** one extra line under the banner (e.g. what the sample family is) */
  note?: React.ReactNode
}) {
  const confirm = useConfirm()
  const [device, setDevice] = useState<'mobile' | 'desktop'>('mobile')
  const [busy, setBusy] = useState(false)
  /** bumped after a clear → the iframe reloads the empty form */
  const [round, setRound] = useState(0)
  // the phone is always a real 390×844 screen; on a short window the whole device is scaled down
  // (owner 2026-12-10: shrinking only the height made a squat phone)
  const slot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = slot.current
    if (!el || device !== 'mobile') return
    const fit = () => {
      const natural = (el.firstElementChild as HTMLElement | null)?.offsetHeight || 1 // offsetHeight ignores the transform
      const room = window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - 24
      el.style.setProperty('--device-scale', String(Math.max(0.55, Math.min(1, room / natural))))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [device])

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

  const panel = (
    <div className="form-test-panel">
      <div className="form-test-banner">
        <FlaskConical className="h-5 w-5 shrink-0" />
        <div className="min-w-0">
          <p className="font-semibold">โหมดทดลอง — ฟอร์มเดียวกับที่ผู้ปกครองเห็น</p>
          <p>กรอกและส่งได้จริงทุกขั้น ข้อมูลติดป้าย "ทดสอบ" แยกจากของจริง ไม่นับในยอดและตัวเลข{note ? <> · {note}</> : null}</p>
        </div>
      </div>
      <div className="form-test-devices">
        <Button type="button" variant={device === 'mobile' ? 'secondary' : 'ghost'} size="sm" onClick={() => setDevice('mobile')}><Smartphone className="h-4 w-4" />มือถือ</Button>
        <Button type="button" variant={device === 'desktop' ? 'secondary' : 'ghost'} size="sm" onClick={() => setDevice('desktop')}><Monitor className="h-4 w-4" />คอมพิวเตอร์</Button>
      </div>
      {onClear && (
        <Button type="button" variant="outline" onClick={clear} disabled={busy}><Trash2 className="h-4 w-4" />ล้างข้อมูลทดสอบ</Button>
      )}
    </div>
  )

  // phone: device left, panel beside it (owner 2026-12-10: the banner on top left the phone tiny) · computer: panel on top
  return (
    <div className={device === 'mobile' ? 'form-test-layout' : 'space-y-4'}>
      {device === 'desktop' && panel}
      <div className="form-test-stage">
        {device === 'mobile' ? (
          <div ref={slot} className="device-phone-slot">
            <div className="device-phone">
              <span className="device-phone-island" aria-hidden />
              <iframe key={round} src={src} title="ฟอร์มทดลอง (มือถือ)" className="device-phone-screen" />
            </div>
          </div>
        ) : (
          <iframe key={round} src={src} title="ฟอร์มทดลอง (คอมพิวเตอร์)" className="device-desktop-screen" />
        )}
      </div>
      {device === 'mobile' && panel}
    </div>
  )
}
