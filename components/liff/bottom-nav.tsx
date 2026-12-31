'use client'

// แท็บล่างของแอปผู้ปกครอง — หน้าตา/พฤติกรรมอยู่ใน <BottomTabBar> (ใช้ร่วมกับ /team)
// แท็บ VEX (ทีมแข่ง: แข่งครั้งถัดไป / ซ้อม / จองวันซ้อม) โผล่เฉพาะบ้านที่มีลูกอยู่ทีม → hooks/useHasTeam

import { Calendar, Home, Images, Trophy, UsersRound } from 'lucide-react'
import { BottomTabBar, type BottomTab } from '@/components/liff/bottom-tab-bar'
import { useHasTeam } from '@/hooks/useHasTeam'

const HOME: BottomTab = { label: 'หน้าหลัก', icon: Home, path: '/liff', match: (p) => p === '/liff' || p.startsWith('/liff/course') }
const SCHEDULE: BottomTab = { label: 'ตารางเรียน', icon: Calendar, path: '/liff/schedule', match: (p) => p.startsWith('/liff/schedule') || p.startsWith('/liff/makeup') }
const WORK: BottomTab = { label: 'ผลงาน', icon: Images, path: '/liff/feedback', match: (p) => p.startsWith('/liff/feedback') }
const VEX: BottomTab = { label: 'VEX', icon: Trophy, path: '/liff/team', match: (p) => p.startsWith('/liff/team') || p.startsWith('/liff/trip') }
const FAMILY: BottomTab = { label: 'ครอบครัว', icon: UsersRound, path: '/liff/profile', match: (p) => p.startsWith('/liff/profile') }

export function BottomNav() {
  const hasTeam = useHasTeam()
  return <BottomTabBar tabs={hasTeam ? [HOME, SCHEDULE, WORK, VEX, FAMILY] : [HOME, SCHEDULE, WORK, FAMILY]} />
}
