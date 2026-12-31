'use client'

// "เพิ่มเติม" (last bottom tab) = a sheet that slides up over the page you are on, never a page of its own
// (owner 1 Jan 2027). Icon tiles; a tile with details opens them under the row, inside the same sheet.
// Sheet = the shared Dialog (`html.app-sheets`: slide, drag down to close), expand = `Collapse` of @kwamkid/ui.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Blocks, ExternalLink, Trophy } from 'lucide-react'
import { Collapse } from '@kwamkid/ui/motion'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BuilderCode } from '@/components/liff/builder-code'
import { useLiff } from '@/components/liff/liff-provider'
import { useBuilderKids } from '@/hooks/useBuilderKids'
import { useHasTeam } from '@/hooks/useHasTeam'
import { CODELAB_APPS } from '@/lib/liff-apps'
import { openOutside, outsideLink } from '@/lib/line/open-outside'

const BUILDER = 'builder'

export function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const { liff } = useLiff()
  const hasTeam = useHasTeam()
  const { kids, load, renew } = useBuilderKids()
  // `shown` stays while the block closes, so it does not empty before the motion ends
  const [shown, setShown] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (!open) return
    setExpanded(false)
    load()
  }, [open, load])

  const isOn = (key: string) => expanded && shown === key
  const toggle = (key: string) => { setExpanded(!isOn(key)); setShown(key) }
  const app = CODELAB_APPS.find((a) => a.url === shown)

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="gap-0 sm:max-w-md">
        <DialogHeader className="pb-5">
          <DialogTitle>เพิ่มเติม</DialogTitle>
          <DialogDescription className="sr-only">ทีมแข่ง VEX รหัสต่อหุ่นยนต์ VEX 3D และแอปของ CodeLab</DialogDescription>
        </DialogHeader>
        <div className="menu-tiles sm:grid-cols-4">
          {hasTeam && (
            <button type="button" className="menu-tile m-pressable" onClick={() => { onClose(); router.push('/liff/team') }}>
              <span className="menu-tile-icon text-amber-600"><Trophy /></span>
              <span className="menu-tile-label">ทีมแข่ง VEX</span>
            </button>
          )}
          {kids.length > 0 && (
            <button type="button" className="menu-tile m-pressable" aria-expanded={isOn(BUILDER)} onClick={() => toggle(BUILDER)}>
              <span className="menu-tile-icon text-blue-600"><Blocks /></span>
              <span className="menu-tile-label">VEX 3D</span>
            </button>
          )}
          {CODELAB_APPS.map((a) => (
            <button key={a.url} type="button" className="menu-tile m-pressable" aria-expanded={isOn(a.url)} onClick={() => toggle(a.url)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="menu-tile-icon"><img src={a.icon} alt="" /></span>
              <span className="menu-tile-label">{a.name}</span>
            </button>
          ))}
        </div>
        <Collapse open={expanded}>
          <div className="pt-5 text-base" inert={!expanded}>
            {shown === BUILDER && <BuilderCode kids={kids} onRenew={renew} />}
            {app && (
              <div className="space-y-3">
                <p>{app.text}{app.note && <span className="block text-muted-foreground">{app.note}</span>}</p>
                {/* used by the child, held by the parent: sending the link comes first */}
                <div className="flex gap-2">
                  <CopyButton key={app.url} label="คัดลอกส่งให้ลูก" text={[app.name, outsideLink(app.url), app.note].filter(Boolean).join('\n')} size="default" variant="secondary" className="flex-1" />
                  <Button variant="ghost" onClick={() => openOutside(liff, app.url)}><ExternalLink />เปิด</Button>
                </div>
              </div>
            )}
          </div>
        </Collapse>
      </DialogContent>
    </Dialog>
  )
}
