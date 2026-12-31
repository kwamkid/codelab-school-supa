'use client'

// "เพิ่มเติม": VEX team (homes with a child in a team), the 3D builder's code + PIN, CodeLab's other apps

import { useRouter } from 'next/navigation'
import { Trophy } from 'lucide-react'
import { BuilderCode } from '@/components/liff/builder-code'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffPageHeader } from '@/components/liff/page-header'
import { LiffRow, LiffSection } from '@/components/liff/parts'
import { ProfileButton } from '@/components/liff/profile-button'
import { useHasTeam } from '@/hooks/useHasTeam'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { CODELAB_APPS } from '@/lib/liff-apps'
import { openOutside } from '@/lib/line/open-outside'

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
          <div className="soft-card">
            {CODELAB_APPS.map((a) => <LiffRow key={a.url} image={a.icon} title={a.name} text={a.text} onClick={() => openOutside(liff, a.url)} />)}
          </div>
        </LiffSection>
      </div>
    </>
  )
}
