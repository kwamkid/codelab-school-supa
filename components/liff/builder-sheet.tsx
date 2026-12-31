'use client'

// "ต่อหุ่นยนต์ 3D": one row (home + family page) for homes with a child in a VEX course or team → sheet with
// each child's code, their PIN (set or replaced by the parent) and the address of the builder (/3d).

import { useCallback, useEffect, useRef, useState } from 'react'
import { Blocks, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { PinInput } from '@/components/ui/pin-input'
import { StudentBadge } from '@/components/ui/student-badge'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffRow } from '@/components/liff/parts'
import { useRefreshPart } from '@/hooks/usePageRefresh'
import { getLiffCache, setLiffCache } from '@/lib/line/liff-cache'
import { liffFetch } from '@/lib/line/liff-fetch'
import type { BuilderKid } from '@/lib/supabase/services/liff-vex-builder'
import { STUDENT_BUILDER_PATH } from '@/lib/vex/builder-api'
import { pinProblem } from '@/lib/vex/pin'

const API = '/api/liff/vex-builder'

function KidPin({ kid, userId, onSaved }: { kid: BuilderKid; userId: string; onSaved: (kids: BuilderKid[]) => void }) {
  const [editing, setEditing] = useState(!kid.hasPin)
  const [pin, setPin] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy.current) return
    const problem = pinProblem(pin)
    if (problem) return void toast.error(problem)
    busy.current = true
    setSaving(true)
    try {
      const { kids } = await liffFetch<{ kids: BuilderKid[] }>(API, { lineUserId: userId, action: 'pin', studentId: kid.id, pin })
      toast.success(`ตั้ง PIN ของ${kid.name}แล้ว`)
      setPin('')
      setEditing(false)
      onSaved(kids)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'ตั้ง PIN ไม่สำเร็จ')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  return (
    <div className="space-y-3 py-4 first:pt-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <StudentBadge name={kid.name} size="md" />
          <p className="mt-1 text-muted-foreground">รหัสนักเรียน <b className="num text-lg text-foreground">{kid.code}</b></p>
        </div>
        {!editing && <Button variant="secondary" onClick={() => setEditing(true)}>เปลี่ยน PIN</Button>}
      </div>
      {editing && (
        <form onSubmit={save} className="space-y-2">
          <Label htmlFor={`pin-${kid.id}`} className="text-base">{kid.hasPin ? 'PIN ใหม่ 6 ตัว' : 'ตั้ง PIN 6 ตัว'}</Label>
          <div className="flex gap-2">
            <PinInput id={`pin-${kid.id}`} value={pin} onChange={setPin} className="min-w-0 flex-1" />
            <Button type="submit" disabled={saving || pin.length < 6}>{saving ? 'กำลังบันทึก…' : 'บันทึก'}</Button>
          </div>
          <p className="text-muted-foreground">จดไว้ให้ลูกด้วย ระบบไม่แสดง PIN ซ้ำ แต่ตั้งใหม่ได้เสมอ</p>
        </form>
      )}
    </div>
  )
}

export function BuilderRow({ enabled }: { enabled: boolean }) {
  const { liff, profile, isLoading } = useLiff()
  const userId = profile?.userId
  const key = `vex-builder:${userId}`
  const [kids, setKids] = useState<BuilderKid[]>(() => (userId && getLiffCache<BuilderKid[]>(key)) || [])
  const [open, setOpen] = useState(false)
  const keep = useCallback((list: BuilderKid[]) => {
    setLiffCache(key, list)
    setKids(list)
  }, [key])
  const load = useCallback(async () => {
    if (!enabled || isLoading || !userId) return
    try {
      keep((await liffFetch<{ kids: BuilderKid[] }>(API, { lineUserId: userId, action: 'data' })).kids)
    } catch (e) {
      console.error('[vex-builder] load error', e) // the rest of the page does not depend on it
    }
  }, [enabled, isLoading, userId, keep])
  useEffect(() => { load() }, [load])
  useRefreshPart(load)

  if (!kids.length || !userId) return null
  const url = `${window.location.origin}${STUDENT_BUILDER_PATH}`
  const go = () => {
    if (liff?.isInClient?.()) liff.openWindow({ url, external: true })
    else window.open(url, '_blank', 'noopener')
  }
  return (
    <>
      <div className="soft-card">
        <LiffRow
          icon={Blocks} tone="aqua" title="ต่อหุ่นยนต์ VEX 3D"
          text={kids.some((k) => !k.hasPin) ? 'ตั้ง PIN ให้ลูกเข้าไปต่อเล่นที่บ้านได้' : 'รหัสและ PIN สำหรับให้ลูกเข้าเล่น'}
          onClick={() => setOpen(true)}
        />
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>ต่อหุ่นยนต์ VEX 3D</DialogTitle>
            <DialogDescription className="text-base">ลูกเข้าด้วยรหัสนักเรียนกับ PIN ใช้คอมพิวเตอร์หรือแท็บเล็ตจะต่อง่ายกว่ามือถือ</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-base">
            <div className="divide-y divide-border">
              {kids.map((k) => <KidPin key={k.id} kid={k} userId={userId} onSaved={keep} />)}
            </div>
            <div className="flex items-center gap-3">
              <p className="min-w-0 flex-1 break-all font-semibold">{url.replace(/^https?:\/\//, '')}</p>
              <CopyButton text={url} size="default" variant="secondary" />
            </div>
            <Button size="lg" className="w-full" onClick={go}><ExternalLink />เปิดหน้าต่อหุ่นยนต์</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
