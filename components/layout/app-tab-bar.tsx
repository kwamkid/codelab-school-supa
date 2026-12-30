'use client'

// Phone / tablet bottom tabs of the admin app (below lg; the desktop keeps its sidebar).
// Admin: วันนี้ · แชท · ทดลองเรียน · โทรตาม · คลาสเรียน (all other pages = grid button in the top bar → /menu).
// Teacher: วันนี้ · สไลด์ · VEX · เพิ่มเติม. Numbers = the menu badges. Look: `.app-tab*` in globals.css.
// Shown on top-level pages only (the layout decides) — detail pages have the back arrow instead.

import { useEffect, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  CalendarCheck, GraduationCap, LayoutGrid, MessageCircle, PhoneCall, Presentation, TestTube, Trophy,
  type LucideIcon,
} from 'lucide-react'
import { CountBadge, Pressable } from '@kwamkid/ui/motion'
import type { StaffRole } from '@/lib/auth/route-access'
import type { NavCounts } from '@/contexts/NavCountsContext'

interface AppTab {
  href: string
  label: string
  icon: LucideIcon
  /** active for every path under this prefix (default = href) */
  prefix?: string
  count?: keyof NavCounts
}

const ADMIN_TABS: AppTab[] = [
  { href: '/dashboard', label: 'วันนี้', icon: CalendarCheck },
  { href: '/chat', label: 'แชท', icon: MessageCircle, count: 'chat' },
  { href: '/trial', label: 'ทดลองเรียน', icon: TestTube, count: 'trial' },
  { href: '/followups', label: 'โทรตาม', icon: PhoneCall, count: 'followups' },
  { href: '/classes', label: 'คลาสเรียน', icon: GraduationCap },
]

const TEACHER_TABS: AppTab[] = [
  { href: '/teacher', label: 'วันนี้', icon: CalendarCheck },
  { href: '/teaching/slides', label: 'สไลด์', icon: Presentation },
  { href: '/vexteam/practices', label: 'VEX', icon: Trophy, prefix: '/vexteam' },
  { href: '/menu', label: 'เพิ่มเติม', icon: LayoutGrid },
]

const isUnder = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`)

export function AppTabBar({ role, counts }: { role: StaffRole; counts: NavCounts }) {
  const pathname = usePathname()
  const router = useRouter()
  const [, startTransition] = useTransition()
  // lights up on the tap itself, before the next page has loaded
  const [pending, setPending] = useState<string | null>(null)
  useEffect(() => setPending(null), [pathname])

  const tabs = role === 'teacher' ? TEACHER_TABS : ADMIN_TABS
  const current =
    pending ??
    tabs.find((t) => isUnder(pathname, t.prefix ?? t.href))?.href ??
    (role === 'teacher' ? '/menu' : null)

  const go = (href: string) => {
    if (href === pathname) {
      document.querySelector('.admin-main')?.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setPending(href)
    startTransition(() => router.push(href))
  }

  return (
    <nav className="app-tabbar" aria-label="เมนูหลัก">
      {tabs.map((t) => {
        const Icon = t.icon
        const active = t.href === current
        return (
          <Pressable
            key={t.href}
            className="app-tab"
            hapticOnPress="tap"
            aria-current={active ? 'page' : undefined}
            onClick={() => go(t.href)}
          >
            <span className="app-tab-icon">
              <Icon />
              {t.count && <CountBadge count={counts[t.count]} className="app-tab-count" />}
            </span>
            <span className="app-tab-label">{t.label}</span>
          </Pressable>
        )
      })}
    </nav>
  )
}
