'use client'

// "เพิ่มเติม" (last bottom tab) = a sheet that slides up over the page you are on, never a page of its own
// (owner 1 Jan 2027). Each row says what the thing is; tapping it opens its page (/liff/apps/<key>, /liff/team).
// Sheet = the shared Dialog (`html.app-sheets`: slide, drag down to close).

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Blocks, Trophy } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LiffRow } from '@/components/liff/parts'
import { useBuilderKids } from '@/hooks/useBuilderKids'
import { useHasTeam } from '@/hooks/useHasTeam'
import { CODELAB_APPS, VEX_3D } from '@/lib/liff-apps'

export function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const hasTeam = useHasTeam()
  const { kids, load } = useBuilderKids()
  useEffect(() => { if (open) load() }, [open, load])
  const go = (path: string) => { onClose(); router.push(path) }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="gap-2">
        <DialogHeader>
          <DialogTitle>เพิ่มเติม</DialogTitle>
          <DialogDescription className="sr-only">ทีมแข่ง VEX และแอปของ CodeLab</DialogDescription>
        </DialogHeader>
        <div className="text-base">
          {hasTeam && <LiffRow icon={Trophy} tone="yellow" title="ทีมแข่ง VEX" text="การแข่ง ตารางซ้อม จองซ้อม" onClick={() => go('/liff/team')} />}
          {CODELAB_APPS.filter((a) => a.key !== VEX_3D || kids.length > 0).map((a) => (
            <LiffRow key={a.key} image={a.icon} icon={Blocks} tone="blue" title={a.name} text={a.text} onClick={() => go(`/liff/apps/${a.key}`)} />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
