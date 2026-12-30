'use client'

// "งานวันนี้" — top row of the admin dashboard: what is waiting for the team,
// one card per job, tap = open that page. Numbers come from the sidebar badges
// (NavCountsContext) so they always match the menu and follow the selected branch.

import Link from 'next/link'
import { MessageCircle, PhoneCall, Repeat, TestTube } from 'lucide-react'
import { KpiCard, type KpiGradient } from '@/components/ui/kpi-card'
import { useNavCounts, type NavCounts } from '@/contexts/NavCountsContext'

const TASKS: { key: keyof NavCounts; href: string; label: string; sub: string; short: string; tone: string; icon: typeof TestTube; gradient: KpiGradient }[] = [
  { key: 'followups', href: '/followups', label: 'ติดตามลูกค้า', sub: 'คนยังไม่ได้โทร', short: 'ต้องโทร', tone: 'magenta', icon: PhoneCall, gradient: 'rose' },
  { key: 'trial', href: '/trial', label: 'ทดลองเรียน', sub: 'จองใหม่ รอติดต่อ', short: 'จองใหม่', tone: 'aqua', icon: TestTube, gradient: 'cyan' },
  { key: 'makeup', href: '/makeup', label: 'ลาและชดเชย', sub: 'รอนัดชดเชย', short: 'รอนัดชดเชย', tone: 'yellow', icon: Repeat, gradient: 'amber' },
  { key: 'chat', href: '/chat', label: 'แชท', sub: 'ยังไม่ได้อ่าน', short: 'ยังไม่อ่าน', tone: 'violet', icon: MessageCircle, gradient: 'violet' },
]

/** phone order = bottom tabs order */
const PHONE_ORDER: (keyof NavCounts)[] = ['chat', 'trial', 'followups', 'makeup']
const PHONE_TASKS = PHONE_ORDER.map((key) => TASKS.find((t) => t.key === key)!)

export function TodayTasks() {
  const counts = useNavCounts()
  if (!counts) return null
  return (
    <>
    <div className="task-tiles lg:hidden">
      {PHONE_TASKS.map((t) => (
        <Link key={t.key} href={t.href} className="task-tile m-pressable" data-tone={t.tone}>
          <t.icon />
          <span className="task-tile-value">{counts[t.key]}</span>
          <span className="task-tile-label">{t.short}</span>
        </Link>
      ))}
    </div>
    <div className="hidden lg:grid grid-cols-4 gap-4">
      {TASKS.map((t) => (
        <Link key={t.key} href={t.href} className="min-w-0 rounded-xl transition hover:opacity-90">
          <KpiCard
            icon={t.icon}
            gradient={t.gradient}
            label={t.label}
            value={counts[t.key]}
            sub={counts[t.key] ? t.sub : 'ไม่มีงานค้าง'}
            className="h-full"
          />
        </Link>
      ))}
    </div>
    </>
  )
}
