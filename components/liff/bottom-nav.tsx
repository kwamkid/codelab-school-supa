'use client'

// แท็บล่างของแอปผู้ปกครอง — หน้าตา/พฤติกรรมอยู่ใน <BottomTabBar> (ใช้ร่วมกับ /team)
// เพิ่มเติม = แผ่นเลื่อนขึ้นจากล่าง (MoreSheet): ทีมแข่ง VEX, VEX 3D, แอปอื่นของ CodeLab · ครอบครัว = รูปโปรไฟล์มุมขวาบน (ProfileButton)

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Calendar, Ellipsis, Home, Images } from 'lucide-react'
import { BottomTabBar, type BottomTab } from '@/components/liff/bottom-tab-bar'
import { MoreSheet } from '@/components/liff/more-sheet'

const HOME: BottomTab = { label: 'หน้าหลัก', icon: Home, path: '/liff', match: (p) => p === '/liff' || p.startsWith('/liff/course') }
const SCHEDULE: BottomTab = { label: 'ตารางเรียน', icon: Calendar, path: '/liff/schedule', match: (p) => p.startsWith('/liff/schedule') || p.startsWith('/liff/makeup') }
const WORK: BottomTab = { label: 'ผลงาน', icon: Images, path: '/liff/feedback', match: (p) => p.startsWith('/liff/feedback') }
const MORE: BottomTab = { label: 'เพิ่มเติม', icon: Ellipsis, path: 'more', match: (p) => ['/liff/team', '/liff/trip', '/liff/apps'].some((x) => p.startsWith(x)) }

export function BottomNav() {
  const [more, setMore] = useState(false)
  const pathname = usePathname()
  useEffect(() => { setMore(false) }, [pathname]) // the sheet stays, with a spinner on the tapped row, until its page is there
  return (
    <>
      <BottomTabBar tabs={[HOME, SCHEDULE, WORK, { ...MORE, open: more, onPress: () => setMore(true) }]} />
      <MoreSheet open={more} onClose={() => setMore(false)} />
    </>
  )
}
