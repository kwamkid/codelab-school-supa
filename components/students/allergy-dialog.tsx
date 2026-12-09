'use client'

// "เด็กคนไหนแพ้อะไร" — modal list of students with a real allergy (lib/allergy.ts), searchable.
// Opened from the students page (summary card / the "แพ้" chip on a row, which pre-fills the search).

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SearchInput } from '@/components/ui/search-input'
import { StudentInfo } from '@/components/ui/person-info'
import { Pill } from '@/components/ui/pill'
import { allergyText } from '@/lib/allergy'

export interface AllergyStudent {
  id: string
  name: string
  nickname?: string | null
  profileImage?: string | null
  schoolName?: string | null
  allergies?: string | null
  specialNeeds?: string | null
  parentName?: string | null
}

export function AllergyDialog({ open, onOpenChange, students, initialSearch = '' }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  students: AllergyStudent[]
  initialSearch?: string
}) {
  const [q, setQ] = useState(initialSearch)
  useEffect(() => { if (open) setQ(initialSearch) }, [open, initialSearch])

  const allergic = useMemo(
    () => students.map((s) => ({ s, text: allergyText(s.allergies) })).filter((x): x is { s: AllergyStudent; text: string } => !!x.text),
    [students],
  )
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return allergic
    return allergic.filter(({ s, text }) =>
      [s.name, s.nickname, s.parentName, text].some((v) => v?.toLowerCase().includes(t)))
  }, [allergic, q])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-red-500" /> ประวัติแพ้ ({allergic.length} คน)
          </DialogTitle>
          <DialogDescription className="text-base">ค้นหาชื่อเด็ก หรือสิ่งที่แพ้ เช่น ถั่ว · อาหารทะเล</DialogDescription>
        </DialogHeader>
        <SearchInput value={q} onChange={setQ} placeholder="ค้นหาเด็ก หรือสิ่งที่แพ้" />
        <div className="max-h-[55vh] overflow-y-auto -mx-1 px-1 space-y-2">
          {list.length === 0 && <p className="py-6 text-center text-gray-500">ไม่พบรายการ</p>}
          {list.map(({ s, text }) => (
            <div key={s.id} className="rounded-lg bg-red-50 px-3 py-2.5 space-y-1.5">
              <StudentInfo
                student={{ name: s.name, nickname: s.nickname, imageUrl: s.profileImage, schoolName: s.schoolName }}
                show={['nickname', 'school']}
              />
              <div className="pl-10 text-red-700">แพ้: {text}</div>
              {s.specialNeeds?.trim() && <div className="pl-10"><Pill tone="amber" size="sm">ความต้องการพิเศษ: {s.specialNeeds}</Pill></div>}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
