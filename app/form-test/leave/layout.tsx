'use client'

// Leave-request test pages (iframe of /makeup/test): ตารางเรียน (แจ้งลา) + ลาและชดเชย, with the same
// bottom tab bar look as the parent app. Sample family + virtual enrollments: lib/supabase/services/form-test-family.ts.

import { Calendar, CalendarOff } from 'lucide-react'
import { RoleGate } from '@/components/auth/role-gate'
import { BottomTabBar, type BottomTab } from '@/components/liff/bottom-tab-bar'

const TABS: BottomTab[] = [
  { label: 'ตารางเรียน', icon: Calendar, path: '/form-test/leave', match: (p) => p === '/form-test/leave' },
  { label: 'ลาและชดเชย', icon: CalendarOff, path: '/form-test/leave/makeup', match: (p) => p.startsWith('/form-test/leave/makeup') },
]

export default function LeaveTestLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <div className="min-h-screen bg-gray-50 pb-[72px]">{children}</div>
      <BottomTabBar tabs={TABS} />
    </RoleGate>
  )
}
