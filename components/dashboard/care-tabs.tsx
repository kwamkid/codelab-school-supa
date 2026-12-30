'use client'

// "เด็กที่ต้องดูแล" (owner 9 Dec 2026) — ONE box with tabs instead of three stacked cards:
//   ⚠ แพ้ (kids with an allergy attending the day) · 📷 ต้องถ่ายรูป · 🎂 วันเกิด
// Each list fetches its own data and reports a count; a tab only shows when it has kids,
// the box hides when all are empty. Opens the most urgent non-empty tab (allergy first).
// `summary` (dashboard): on phones the box starts as one row of counts, tap = open the lists under it.
// Dashboard: branch from context + the selected date. /teacher: teacherId (+ date), no photo tab.

import { useCallback, useState } from 'react'
import { AlertTriangle, Cake, Camera, ChevronDown } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Pill, type PillTone } from '@/components/ui/pill'
import { AllergyTodayList } from '@/components/dashboard/allergy-today-card'
import { PhotoTodoList } from '@/components/dashboard/photo-todo-card'
import { BirthdayList } from '@/components/dashboard/birthday-card'
import { cn } from '@/lib/utils'

type TabKey = 'allergy' | 'photo' | 'birthday'

const TABS: { key: TabKey; label: string; short: string; icon: typeof Cake; tone: PillTone; iconClass: string }[] = [
  { key: 'allergy', label: 'แพ้อาหาร/ยา', short: 'แพ้', icon: AlertTriangle, tone: 'red', iconClass: 'text-red-600' },
  { key: 'photo', label: 'ต้องถ่ายรูป', short: 'ถ่ายรูป', icon: Camera, tone: 'amber', iconClass: 'text-amber-600' },
  { key: 'birthday', label: 'วันเกิด', short: 'วันเกิด', icon: Cake, tone: 'pink', iconClass: 'text-pink-500' },
]

export default function CareTabs({ teacherId, date, showPhoto = true, summary = false }: { teacherId?: string; date?: string; showPhoto?: boolean; summary?: boolean }) {
  const [counts, setCounts] = useState<Record<TabKey, number>>({ allergy: 0, photo: 0, birthday: 0 })
  const [picked, setPicked] = useState<TabKey | null>(null)
  const [open, setOpen] = useState(false)

  const setAllergy = useCallback((n: number) => setCounts((c) => (c.allergy === n ? c : { ...c, allergy: n })), [])
  const setPhoto = useCallback((n: number) => setCounts((c) => (c.photo === n ? c : { ...c, photo: n })), [])
  const setBirthday = useCallback((n: number) => setCounts((c) => (c.birthday === n ? c : { ...c, birthday: n })), [])

  const visible = TABS.filter((t) => (t.key !== 'photo' || showPhoto) && counts[t.key] > 0)
  const active: TabKey | undefined = visible.find((t) => t.key === picked)?.key ?? visible[0]?.key

  return (
    // no frame: the lists are item cards already (owner rule: no card-in-card)
    <section className={cn(visible.length ? 'space-y-3' : 'hidden')}>
      {summary && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="soft-card care-summary m-pressable press-flat lg:hidden">
          <span className="shrink-0 font-semibold">ต้องดูแล</span>
          <span className="flex min-w-0 flex-1 flex-wrap justify-end gap-1.5">
            {visible.map((t) => <Pill key={t.key} tone={t.tone} size="sm">{t.short} {counts[t.key]}</Pill>)}
          </span>
          <ChevronDown className="care-summary-chevron" />
        </button>
      )}
      <div className={cn('space-y-3', summary && !open && 'hidden lg:block')}>
      {visible.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className={cn('text-lg font-semibold', summary && 'hidden lg:block')}>เด็กที่ต้องดูแล</h2>
          <Tabs value={active} onValueChange={(v) => setPicked(v as TabKey)}>
            <TabsList className="h-auto flex-wrap justify-start">
              {visible.map((t) => (
                <TabsTrigger key={t.key} value={t.key} className="gap-2 px-3 py-2 text-base">
                  <t.icon className={cn('h-4 w-4', t.iconClass)} />
                  {t.label}
                  <Pill tone={t.tone} size="xs">{counts[t.key]}</Pill>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      )}
      <div className={active === 'allergy' ? '' : 'hidden'}>
        <AllergyTodayList teacherId={teacherId} date={date} onCount={setAllergy} />
      </div>
      {showPhoto && (
        <div className={active === 'photo' ? '' : 'hidden'}>
          <PhotoTodoList date={date} onCount={setPhoto} />
        </div>
      )}
      <div className={active === 'birthday' ? '' : 'hidden'}>
        <BirthdayList teacherId={teacherId} onCount={setBirthday} />
      </div>
      </div>
    </section>
  )
}
