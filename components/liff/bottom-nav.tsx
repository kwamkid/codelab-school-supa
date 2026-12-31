'use client'

// แท็บล่างของแอปผู้ปกครอง — หน้าตา/พฤติกรรมอยู่ใน <BottomTabBar> (ใช้ร่วมกับ /team)
// เพิ่มเติม = ทีมแข่ง VEX, รหัส VEX 3D, แอปอื่นของ CodeLab · ครอบครัว = รูปโปรไฟล์มุมขวาบน (ProfileButton)

import { Calendar, Ellipsis, Home, Images } from 'lucide-react'
import { BottomTabBar, type BottomTab } from '@/components/liff/bottom-tab-bar'

const HOME: BottomTab = { label: 'หน้าหลัก', icon: Home, path: '/liff', match: (p) => p === '/liff' || p.startsWith('/liff/course') }
const SCHEDULE: BottomTab = { label: 'ตารางเรียน', icon: Calendar, path: '/liff/schedule', match: (p) => p.startsWith('/liff/schedule') || p.startsWith('/liff/makeup') }
const WORK: BottomTab = { label: 'ผลงาน', icon: Images, path: '/liff/feedback', match: (p) => p.startsWith('/liff/feedback') }
const MORE: BottomTab = { label: 'เพิ่มเติม', icon: Ellipsis, path: '/liff/more', match: (p) => ['/liff/more', '/liff/team', '/liff/trip'].some((x) => p.startsWith(x)) }
const TABS = [HOME, SCHEDULE, WORK, MORE]

export const BottomNav = () => <BottomTabBar tabs={TABS} />
