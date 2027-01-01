'use client'

// "เพิ่มเติม" (last bottom tab) = a sheet that slides up over the page you are on, never a page of its own
// (owner 1 Jan 2027). Each row says what the thing is; tapping it opens its page (/liff/apps/<key>, /liff/team).
// Sheet = the shared Dialog (`html.app-sheets`: slide, drag down to close).

import { useEffect, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Blocks, Trophy } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LiffRow } from '@/components/liff/parts'
import { useBuilderKids } from '@/hooks/useBuilderKids'
import { useHasTeam } from '@/hooks/useHasTeam'
import { CODELAB_APPS, VEX_3D } from '@/lib/liff-apps'
import { tr } from '@/lib/i18n/parent'

const appPath = (key: string) => `/liff/apps/${key}`

export function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const hasTeam = useHasTeam()
  const { kids, load } = useBuilderKids()
  const pathname = usePathname()
  const [going, setGoing] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  useEffect(() => {
    if (!open) return
    setGoing(null)
    load()
    router.prefetch('/liff/team')
    CODELAB_APPS.forEach((a) => router.prefetch(appPath(a.key)))
  }, [open, load, router])
  const go = (path: string) => {
    if (going) return // not `disabled`: that throws the focus ring onto the whole sheet
    if (path === pathname) return onClose()
    setGoing(path)
    startTransition(() => router.push(path)) // BottomNav closes the sheet when the page has changed
  }
  const row = (path: string) => ({ busy: going === path, onClick: () => go(path) })

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="gap-2">
        <DialogHeader>
          <DialogTitle>{tr('เพิ่มเติม')}</DialogTitle>
          <DialogDescription className="sr-only">{tr('ทีมแข่ง VEX และแอปของ CodeLab')}</DialogDescription>
        </DialogHeader>
        <div className="text-base">
          {hasTeam && <LiffRow icon={Trophy} tone="yellow" title={tr('ทีมแข่ง VEX')} text={tr('การแข่ง ตารางซ้อม จองซ้อม')} {...row('/liff/team')} />}
          {CODELAB_APPS.filter((a) => a.key !== VEX_3D || kids.length > 0).map((a) => (
            <LiffRow key={a.key} image={a.icon} icon={Blocks} tone="blue" title={a.name} text={a.text} {...row(appPath(a.key))} />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
