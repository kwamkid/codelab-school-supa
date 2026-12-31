'use client'

// แถบแท็บล่างของหน้าจอฝั่งผู้ปกครอง — หน้าตา/พฤติกรรมกลางตัวเดียว ใช้ทั้ง
// แอปผู้ปกครอง (components/liff/bottom-nav.tsx) และแอปทีม (/team)
// เดิมสองที่ก๊อปโค้ดกันมา แก้สไตล์ทีต้องไล่แก้ทั้งคู่
//
// Look = the staff app's tabs (`.app-tab*`), frame `.liff-nav` in globals.css
// กดแล้วติดสถานะ "กำลังไป" (ไอคอนหมุน + ไฮไลต์) ทันทีก่อนหน้าใหม่จะโหลดเสร็จ
// เพื่อให้รู้สึกว่าแตะแล้วตอบสนอง

import { useEffect, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Loader2, type LucideIcon } from 'lucide-react'

export interface BottomTab {
  /** path ที่จะไปเมื่อแตะ (ใช้เป็น key ด้วย) */
  path: string
  label: string
  icon: LucideIcon
  /** แท็บนี้ถือว่า active เมื่อ pathname ปัจจุบันเข้าเงื่อนไขนี้ */
  match: (pathname: string) => boolean
  /** opens a sheet over the current page instead of going to `path` */
  onPress?: () => void
  /** that sheet is open: this tab alone is lit */
  open?: boolean
}

export function BottomTabBar({ tabs }: { tabs: BottomTab[] }) {
  const pathname = usePathname()
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [pendingPath, setPendingPath] = useState<string | null>(null)

  // เคลียร์สถานะ "กำลังไป" เมื่อถึงหน้าปลายทางแล้ว
  useEffect(() => {
    setPendingPath(null)
  }, [pathname])

  const anyOpen = tabs.some((t) => t.open)
  const go = ({ path, onPress }: BottomTab) => {
    if (onPress) return onPress()
    if (path === pathname) return
    setPendingPath(path)
    startTransition(() => router.push(path))
  }

  return (
    <nav className="liff-nav">
      <div className="liff-nav-tabs">
        {tabs.map((tab) => {
          const isPending = pendingPath === tab.path
          const active = isPending || (anyOpen ? !!tab.open : !pendingPath && tab.match(pathname))
          const Icon = tab.icon
          return (
            <button
              key={tab.path}
              type="button"
              onClick={() => go(tab)}
              aria-haspopup={tab.onPress ? 'dialog' : undefined}
              aria-current={active ? 'page' : undefined}
              className="app-tab"
            >
              <span className="app-tab-icon">
                {isPending ? <Loader2 className="animate-spin" /> : <Icon strokeWidth={active ? 2.4 : 2} />}
              </span>
              <span className="app-tab-label">{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
