'use client'

// One CodeLab app explained to the parent: what it is, its real screens, how the child gets in.
// Words + pictures come from lib/liff-apps.ts. VEX 3D has the child's code + PIN on top.

import { useParams, useRouter } from 'next/navigation'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { AppTour } from '@/components/liff/app-tour'
import { BuilderCode } from '@/components/liff/builder-code'
import { RobotDemo } from '@/components/liff/robot-demo'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffPageHeader } from '@/components/liff/page-header'
import { useBuilderKids } from '@/hooks/useBuilderKids'
import { useFamilyTeams } from '@/hooks/useHasTeam'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { CODELAB_APPS, VEX_3D, VEX_HUB } from '@/lib/liff-apps'
import { openOutside, outsideLink } from '@/lib/line/open-outside'
import { vexHubLink } from '@/lib/vex/hub-link'
import { tr } from '@/lib/i18n/parent'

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
  const teams = useFamilyTeams()
  const url = app?.key === VEX_HUB ? vexHubLink(teams) : app?.url
  return (
    <>
      <LiffPageHeader title={app?.name ?? tr('แอปของ CodeLab')} onBack={() => router.back()}>
        {app && <p>{app.intro}</p>}
      </LiffPageHeader>
      <div className="liff-body">
        {!app && <div className="soft-card py-6 text-center text-muted-foreground">{tr('ไม่พบแอปนี้')}</div>}
        {app && url && (
          <div className="soft-card space-y-3 py-4">
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => openOutside(liff, url)}><ExternalLink />{tr('เปิดแอป')}</Button>
              <CopyButton label={tr('คัดลอกส่งให้ลูก')} text={[app.name, outsideLink(url), app.access].filter(Boolean).join('\n')} size="default" variant="secondary" className="flex-1" />
            </div>
            {app.access && <p className="text-center text-muted-foreground">{app.access}</p>}
          </div>
        )}
        {app?.key === VEX_3D && <BuilderAccess />}
        {app && <AppTour name={app.name} shots={app.shots} device={app.device} />}
        {app?.key === VEX_3D && <RobotDemo />}
      </div>
    </>
  )
}
