'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Blocks } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SectionLoading } from '@/components/ui/loading'
import { PART_SYSTEMS, type PartsCatalog, type VexPart } from '@/lib/vex/parts'

const PartViewer = dynamic(() => import('./part-viewer'), { ssr: false, loading: () => <div className="part-view"><SectionLoading /></div> })

export function PartDialog({ part, catalog, onClose }: { part: VexPart | null; catalog: PartsCatalog; onClose: () => void }) {
  const facts: [string, string | null | undefined][] = part
    ? [
        ['ระบบ', PART_SYSTEMS[part.s]],
        ['หมวด', catalog.cats.find(([k]) => k === part.c)?.[1]],
        ['รหัส', part.pn],
        ['ขนาด', `${part.dim.map((d) => d.toFixed(1)).join(' × ')} มม.`],
        ['ในชุด GO', part.q ? `${part.q} ชิ้น` : null],
        ['วัสดุ', part.mat?.join(', ')],
        ['ความยาวที่มี', part.range?.join(', ')],
      ]
    : []
  return (
    <Dialog open={!!part} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto md:max-w-4xl">
        {part && (
          <>
            <DialogHeader>
              <DialogTitle>{part.name}</DialogTitle>
              <DialogDescription className="text-base">{part.th}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <PartViewer part={part} />
              <div className="space-y-4">
                <dl className="part-facts">
                  {facts.filter(([, v]) => v).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt>{k}</dt>
                      <dd className="min-w-0 break-words">{v}</dd>
                    </div>
                  ))}
                </dl>
                <Button asChild className="w-full">
                  <Link href={`/vexteam/builder?part=${encodeURIComponent(part.id)}`}><Blocks /> เอาไปต่อ 3D</Link>
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
