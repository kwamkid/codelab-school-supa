'use client'

// "VEX 3D" page (/liff/apps/vex-3d): each child's code + PIN (made by us), one copy button for the whole
// message to the child, and the way into the builder (/3d).

import { useRef, useState } from 'react'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { CopyButton } from '@/components/ui/copy-button'
import { StudentBadge } from '@/components/ui/student-badge'
import { useLiff } from '@/components/liff/liff-provider'
import { openOutside, outsideLink } from '@/lib/line/open-outside'
import type { BuilderKid } from '@/lib/supabase/services/liff-vex-builder'
import { STUDENT_BUILDER_PATH } from '@/lib/vex/builder-api'

export function BuilderCode({ kids, onRenew }: { kids: BuilderKid[]; onRenew: (studentId: string) => Promise<void> }) {
  const { liff } = useLiff()
  const confirm = useConfirm()
  const [renewing, setRenewing] = useState<string | null>(null)
  const busy = useRef(false)

  const renew = async (kid: BuilderKid) => {
    if (busy.current) return
    busy.current = true
    try {
      if (!(await confirm({ title: `เปลี่ยน PIN ของ${kid.name}?`, description: 'PIN เดิมจะใช้ไม่ได้ เครื่องที่เข้าไว้ต้องเข้าใหม่ โมเดลที่บันทึกไว้ยังอยู่ครบ', confirmText: 'เปลี่ยน' }))) return
      setRenewing(kid.id)
      await onRenew(kid.id)
      toast.success(`ได้ PIN ใหม่ของ${kid.name}แล้ว`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'เปลี่ยน PIN ไม่สำเร็จ')
    } finally {
      busy.current = false
      setRenewing(null)
    }
  }

  const url = `${window.location.origin}${STUDENT_BUILDER_PATH}`
  return (
    <div className="divide-y divide-border">
      {kids.map((k) => (
        <div key={k.id} className="space-y-3 py-3.5 first:pt-0">
          {kids.length > 1 && <StudentBadge name={k.name} size="md" />}
          <dl className="login-code">
            <div><dt>รหัสนักเรียน</dt><dd>{k.code}</dd></div>
            <div><dt>PIN</dt><dd>{k.pin}</dd></div>
          </dl>
          <div className="flex gap-2">
            <CopyButton label="คัดลอกส่งให้ลูก" text={`ต่อหุ่นยนต์ VEX 3D\n${outsideLink(url)}\nรหัสนักเรียน ${k.code}\nPIN ${k.pin}`} size="default" variant="secondary" className="flex-1" />
            <Button variant="ghost" disabled={!!renewing} onClick={() => renew(k)}><RefreshCw className={renewing === k.id ? 'animate-spin' : undefined} />เปลี่ยน PIN</Button>
          </div>
        </div>
      ))}
      <div className="space-y-2 pt-3.5">
        <Button size="lg" className="w-full" onClick={() => openOutside(liff, url)}><ExternalLink />เปิดหน้าต่อหุ่นยนต์</Button>
        <p className="text-center text-muted-foreground">คอมพิวเตอร์หรือแท็บเล็ตต่อง่ายกว่ามือถือ</p>
      </div>
    </div>
  )
}
