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
import { said, tr } from '@/lib/i18n/parent'

const builderUrl = () => `${window.location.origin}${STUDENT_BUILDER_PATH}`

/** The way into the builder: under the codes and again at the end of the page. */
export function OpenBuilder() {
  const { liff } = useLiff()
  return (
    <div className="space-y-2">
      <Button size="lg" className="w-full" onClick={() => openOutside(liff, builderUrl())}><ExternalLink />{tr('เปิดหน้าต่อหุ่นยนต์')}</Button>
      <p className="text-center text-muted-foreground">{tr('คอมพิวเตอร์หรือแท็บเล็ตต่อง่ายกว่ามือถือ')}</p>
    </div>
  )
}

export function BuilderCode({ kids, onRenew }: { kids: BuilderKid[]; onRenew: (studentId: string) => Promise<void> }) {
  const confirm = useConfirm()
  const [renewing, setRenewing] = useState<string | null>(null)
  const busy = useRef(false)

  const renew = async (kid: BuilderKid) => {
    if (busy.current) return
    busy.current = true
    try {
      if (!(await confirm({ title: tr('เปลี่ยน PIN ของ{0}?', kid.name), description: tr('PIN เดิมจะใช้ไม่ได้ เครื่องที่เข้าไว้ต้องเข้าใหม่ โมเดลที่บันทึกไว้ยังอยู่ครบ'), confirmText: tr('เปลี่ยน') }))) return
      setRenewing(kid.id)
      await onRenew(kid.id)
      toast.success(tr('ได้ PIN ใหม่ของ{0}แล้ว', kid.name))
    } catch (error) {
      toast.error(error instanceof Error ? said(error.message) : tr('เปลี่ยน PIN ไม่สำเร็จ'))
    } finally {
      busy.current = false
      setRenewing(null)
    }
  }

  const url = builderUrl()
  return (
    <div className="divide-y divide-border">
      {kids.map((k) => (
        <div key={k.id} className="space-y-3 py-3.5 first:pt-0">
          {kids.length > 1 && <StudentBadge name={k.name} size="md" />}
          <dl className="login-code">
            <div><dt>{tr('รหัสนักเรียน')}</dt><dd>{k.code}</dd></div>
            <div><dt>PIN</dt><dd>{k.pin}</dd></div>
          </dl>
          <div className="flex gap-2">
            <CopyButton label={tr('คัดลอกส่งให้ลูก')} text={tr('ต่อหุ่นยนต์ VEX 3D\n{0}\nรหัสนักเรียน {1}\nPIN {2}', outsideLink(url), k.code, k.pin)} size="default" variant="secondary" className="flex-1" />
            <Button variant="ghost" disabled={!!renewing} onClick={() => renew(k)}><RefreshCw className={renewing === k.id ? 'animate-spin' : undefined} />{tr('เปลี่ยน PIN')}</Button>
          </div>
        </div>
      ))}
      <div className="pt-3.5"><OpenBuilder /></div>
    </div>
  )
}
