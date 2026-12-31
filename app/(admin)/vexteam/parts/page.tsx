'use client'

// VEX Team → คลังชิ้นส่วน: every VEX IQ / GO / V5 part with its 3D model (staff only: private bucket `vex-parts`).

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Blocks, Shapes } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageLoading } from '@/components/ui/loading'
import { PageHeader } from '@/components/ui/page-header'
import { PartBrowser } from '@/components/vex/parts/part-browser'
import { PartDialog } from '@/components/vex/parts/part-dialog'
import { loadCatalog } from '@/lib/vex/part-files'
import type { PartsCatalog, VexPart } from '@/lib/vex/parts'

export default function VexPartsPage() {
  const [catalog, setCatalog] = useState<PartsCatalog | null>(null)
  const [part, setPart] = useState<VexPart | null>(null)

  useEffect(() => {
    loadCatalog().then(setCatalog).catch((e) => toast.error(e.message))
  }, [])

  if (!catalog) return <PageLoading />
  return (
    <div className="space-y-4">
      <PageHeader
        title="คลังชิ้นส่วน VEX"
        icon={Shapes}
        iconColor="text-red-500"
        description="โมเดล 3D ของ VEX IQ, GO และ V5 กดที่ชิ้นเพื่อหมุนดูรอบด้าน"
        action={<Button asChild><Link href="/vexteam/builder"><Blocks /> ต่อ 3D</Link></Button>}
      />
      <PartBrowser catalog={catalog} onPick={setPart} />
      <p className="text-sm text-muted-foreground">โมเดล 3D เป็นลิขสิทธิ์ของ VEX Robotics, Inc. ใช้เพื่อการเรียนการสอนภายในเท่านั้น</p>
      <PartDialog part={part} catalog={catalog} onClose={() => setPart(null)} />
    </div>
  )
}
