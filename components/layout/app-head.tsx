'use client'

// components/layout/app-head.tsx — left side of the phone top bar on pages in the app look
// (menu item with `phoneTitle`): logo · big title · today + branch.

import Image from 'next/image'
import { BranchSelector } from '@/components/layout/branch-selector'
import { bangkokToday, thaiWeekdayDateLabel } from '@/lib/format'

export function AppHead({ title }: { title: string }) {
  return (
    <div className="app-head">
      <Image src="/logo-just-logo.svg" alt="CodeLab" width={32} height={32} className="app-head-logo" />
      <div className="min-w-0">
        <h1 className="app-head-title">{title}</h1>
        <div className="app-head-sub">
          <span className="shrink-0">{thaiWeekdayDateLabel(bangkokToday())}</span>
          <span aria-hidden>·</span>
          <BranchSelector compact />
        </div>
      </div>
    </div>
  )
}
