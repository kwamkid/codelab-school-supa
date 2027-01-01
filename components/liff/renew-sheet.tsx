'use client'

// "ต่อคอร์ส": the parent picks what they want, sees the message, and sends it to the admin in LINE.
// Nothing is booked here — the admin confirms course, seat and price in the chat (owner, 31 Dec 2026).

import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffOptions, LineButton, ManBand } from '@/components/liff/parts'
import { openOaChat } from '@/lib/line/oa-chat'
import { kidName } from '@/lib/line/kid-name'
import { timeShown, weekdayFull } from '@/lib/format'
import type { FamilyCourse } from '@/lib/supabase/services/liff-courses'
import { forStaff, tr } from '@/lib/i18n/parent'

type Want = 'same' | 'change' | 'talk'

export function RenewSheet({ course, onClose }: { course: FamilyCourse | null; onClose: () => void }) {
  return (
    <Dialog open={!!course} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">{course && <RenewBody key={course.enrollmentId} course={course} />}</DialogContent>
    </Dialog>
  )
}

function RenewBody({ course }: { course: FamilyCourse }) {
  const { liff } = useLiff()
  const [want, setWant] = useState<Want>('same')
  const kid = kidName(course.studentName)
  const last = course.sessions[course.sessions.length - 1]?.date || course.endDate
  const [y, m, d] = last.split('-').map(Number)
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  // read again in Thai for the staff (forStaff), so made by functions
  const slot = () => `${weekdayFull(weekday)} ${timeShown(`${course.startTime}-${course.endTime}`)}`
  const tail: Record<Want, () => string> = {
    same: () => tr('สะดวกวัน{0} เหมือนเดิมค่ะ', slot()),
    change: () => tr('แต่ขอเปลี่ยนวันหรือเวลาค่ะ'),
    talk: () => tr('ขอรายละเอียดคอร์สต่อไปก่อนค่ะ'),
  }
  const text = forStaff(() => tr('สนใจต่อคอร์สให้{0} ต่อจาก {1}{2} {3}', kidName(course.studentName), course.subjectName, course.branchName ? ` (${course.branchName})` : '', tail[want]()))
  return (
    <>
      <DialogHeader>
        <DialogTitle>{tr('ต่อคอร์สให้{0}', kid)}</DialogTitle>
        <DialogDescription className="sr-only">{tr('เลือกวันที่สะดวก แล้วส่งข้อความให้แอดมินทาง LINE')}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 text-base">
        <ManBand pose="thumbsup" small={tr('เรียนต่อจาก')} big={course.subjectName} />
        <LiffOptions<Want> label={tr('อยากเรียนวันไหน')} value={want} onChange={setWant} options={[
          { value: 'same', label: tr('{0} เหมือนเดิม', slot()) },
          { value: 'change', label: tr('ขอเปลี่ยนวันหรือเวลา') },
          { value: 'talk', label: tr('ขอคุยรายละเอียดก่อน') },
        ]} />
        <div className="space-y-2">
          <p className="font-semibold">{tr('ข้อความที่จะส่งให้แอดมิน')}</p>
          <p className="rounded-xl bg-foreground/5 whitespace-pre-line px-4 py-3">{text}</p>
        </div>
        <LineButton onClick={() => openOaChat(liff, text)}>{tr('ส่งทาง LINE')}</LineButton>
        <p className="text-center text-muted-foreground">{tr('ยังไม่มีค่าใช้จ่าย แอดมินจะตอบกลับในแชท')}</p>
      </div>
    </>
  )
}
