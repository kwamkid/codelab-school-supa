'use client'

// The parent's own LINE picture at the top right of every main tab → family page (/liff/profile)

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { UserRound } from 'lucide-react'
import { useLiff } from '@/components/liff/liff-provider'

export function ProfileButton() {
  const router = useRouter()
  const { profile } = useLiff()
  const [broken, setBroken] = useState(false)
  return (
    <button type="button" className="liff-header-btn -mr-1.5" aria-label="ครอบครัวและโปรไฟล์" onClick={() => router.push('/liff/profile')}>
      {profile?.pictureUrl && !broken
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={profile.pictureUrl} alt="" className="liff-avatar" onError={() => setBroken(true)} />
        : <span className="liff-avatar"><UserRound /></span>}
    </button>
  )
}
