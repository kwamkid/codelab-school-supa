'use client'

// "ต่อหุ่นยนต์ VEX 3D" on the เพิ่มเติม page: each child's code + PIN (made by us), one copy button for the whole
// message to the child, and the way into the builder (/3d). Nothing is shown to homes without a VEX child.

import { useCallback, useEffect, useRef, useState } from 'react'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { CopyButton } from '@/components/ui/copy-button'
import { StudentBadge } from '@/components/ui/student-badge'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffSection } from '@/components/liff/parts'
import { useRefreshPart } from '@/hooks/usePageRefresh'
import { getLiffCache, setLiffCache } from '@/lib/line/liff-cache'
import { liffFetch } from '@/lib/line/liff-fetch'
import { openOutside, outsideLink } from '@/lib/line/open-outside'
import type { BuilderKid } from '@/lib/supabase/services/liff-vex-builder'
import { STUDENT_BUILDER_PATH } from '@/lib/vex/builder-api'

const API = '/api/liff/vex-builder'

export function BuilderCode() {
  const { liff, profile, isLoading } = useLiff()
  const confirm = useConfirm()
  const userId = profile?.userId
  const key = `vex-builder-pin:${userId}`
  const [kids, setKids] = useState<BuilderKid[]>(() => (userId && getLiffCache<BuilderKid[]>(key)) || [])
  const [renewing, setRenewing] = useState<string | null>(null)
  const busy = useRef(false)

  const ask = useCallback(async (body: object) => {
    const { kids: list } = await liffFetch<{ kids: BuilderKid[] }>(API, { lineUserId: userId, ...body })
    setLiffCache(key, list)
    setKids(list)
  }, [userId, key])
  const load = useCallback(async () => {
    if (isLoading || !userId) return
    try {
      await ask({ action: 'data' })
    } catch (e) {
      console.error('[vex-builder] load error', e) // the rest of the page does not depend on it
    }
  }, [isLoading, userId, ask])
  useEffect(() => { load() }, [load])
  useRefreshPart(load)

  const renew = async (kid: BuilderKid) => {
    if (busy.current) return
    busy.current = true
    try {
      if (!(await confirm({ title: `เปลี่ยน PIN ของ${kid.name}?`, description: 'PIN เดิมจะใช้ไม่ได้ เครื่องที่เข้าไว้ต้องเข้าใหม่ โมเดลที่บันทึกไว้ยังอยู่ครบ', confirmText: 'เปลี่ยน' }))) return
      setRenewing(kid.id)
      await ask({ action: 'renew', studentId: kid.id })
      toast.success(`ได้ PIN ใหม่ของ${kid.name}แล้ว`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'เปลี่ยน PIN ไม่สำเร็จ')
    } finally {
      busy.current = false
      setRenewing(null)
    }
  }

  if (!kids.length) return null
  const url = `${window.location.origin}${STUDENT_BUILDER_PATH}`
  return (
    <LiffSection title="ต่อหุ่นยนต์ VEX 3D">
      <div className="soft-card divide-y divide-border">
        {kids.map((k) => (
          <div key={k.id} className="space-y-3 py-3.5">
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
        <div className="space-y-2 py-3.5">
          <Button size="lg" className="w-full" onClick={() => openOutside(liff, url)}><ExternalLink />เปิดหน้าต่อหุ่นยนต์</Button>
          <p className="text-center text-muted-foreground">คอมพิวเตอร์หรือแท็บเล็ตต่อง่ายกว่ามือถือ</p>
        </div>
      </div>
    </LiffSection>
  )
}
