'use client'

// One CodeLab app explained to the parent: what it is, its real screens, how the child gets in.
// Words + pictures come from lib/liff-apps.ts. VEX 3D has the child's code + PIN on top.

import { useParams, useRouter } from 'next/navigation'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { BuilderCode } from '@/components/liff/builder-code'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffPageHeader } from '@/components/liff/page-header'
import { useBuilderKids } from '@/hooks/useBuilderKids'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { CODELAB_APPS, VEX_3D } from '@/lib/liff-apps'
import { openOutside, outsideLink } from '@/lib/line/open-outside'

function BuilderAccess() {
  const { kids, load, renew } = useBuilderKids()
  usePageRefresh(load)
  if (!kids.length) return null
  return <div className="soft-card py-4"><BuilderCode kids={kids} onRenew={renew} /></div>
}

export default function LiffAppPage() {
  const router = useRouter()
  const { liff } = useLiff()
  const { key } = useParams<{ key: string }>()
  const app = CODELAB_APPS.find((a) => a.key === key)
  const { url } = app ?? {}
  return (
    <>
      <LiffPageHeader title={app?.name ?? 'แอปของ CodeLab'} onBack={() => router.back()}>
        {app && <p>{app.intro}</p>}
      </LiffPageHeader>
      <div className="liff-body">
        {!app && <div className="soft-card py-6 text-center text-muted-foreground">ไม่พบแอปนี้</div>}
        {app && url && (
          <div className="soft-card space-y-3 py-4">
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => openOutside(liff, url)}><ExternalLink />เปิดแอป</Button>
              <CopyButton label="คัดลอกส่งให้ลูก" text={[app.name, outsideLink(url), app.access].filter(Boolean).join('\n')} size="default" variant="secondary" className="flex-1" />
            </div>
            {app.access && <p className="text-center text-muted-foreground">{app.access}</p>}
          </div>
        )}
        {app?.key === VEX_3D && <BuilderAccess />}
        {app?.shots.map((s) => (
          <section key={s.image} className="soft-card app-shot">
            <h2 className="font-semibold">{s.title}</h2>
            <p className="text-muted-foreground">{s.text}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.image} alt={`หน้าจอ ${app.name}: ${s.title}`} width={780} height={1200} loading="lazy" />
          </section>
        ))}
      </div>
    </>
  )
}
