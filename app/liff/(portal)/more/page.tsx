'use client'

// "เพิ่มเติม": VEX team (homes with a child in a team), the 3D builder's code + PIN, CodeLab's other apps

import { useRouter } from 'next/navigation'
import { ExternalLink, Trophy } from 'lucide-react'
import { BuilderCode } from '@/components/liff/builder-code'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffPageHeader } from '@/components/liff/page-header'
import { LiffRow, LiffSection } from '@/components/liff/parts'
import { ProfileButton } from '@/components/liff/profile-button'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { useHasTeam } from '@/hooks/useHasTeam'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { CODELAB_APPS } from '@/lib/liff-apps'
import { openOutside, outsideLink } from '@/lib/line/open-outside'

export default function LiffMorePage() {
  const router = useRouter()
  const { liff } = useLiff()
  const hasTeam = useHasTeam()
  usePageRefresh()
  return (
    <>
      <LiffPageHeader title="เพิ่มเติม" action={<ProfileButton />} />
      <div className="liff-body">
        {hasTeam && (
          <div className="soft-card">
            <LiffRow icon={Trophy} tone="yellow" title="ทีมแข่ง VEX" text="การแข่ง ตารางซ้อม จองซ้อม" onClick={() => router.push('/liff/team')} />
          </div>
        )}
        <BuilderCode />
        <LiffSection title="แอปของ CodeLab">
          {/* used by the child, held by the parent: sending the link comes first */}
          <div className="soft-card divide-y divide-border">
            {CODELAB_APPS.map((a) => (
              <div key={a.url} className="pb-3.5">
                <LiffRow image={a.icon} title={a.name} text={a.text} />
                <div className="flex gap-2">
                  <CopyButton label="คัดลอกส่งให้ลูก" text={[a.name, outsideLink(a.url), a.note].filter(Boolean).join('\n')} size="default" variant="secondary" className="flex-1" />
                  <Button variant="ghost" onClick={() => openOutside(liff, a.url)}><ExternalLink />เปิด</Button>
                </div>
              </div>
            ))}
          </div>
        </LiffSection>
      </div>
    </>
  )
}
