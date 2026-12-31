'use client'

// "ต่อคอร์ส": the parent picks what they want, sees the message, and sends it to the admin in LINE.
// Nothing is booked here — the admin confirms course, seat and price in the chat (owner, 31 Dec 2026).

import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffOptions, LineButton, ManBand } from '@/components/liff/parts'
import { openOaChat } from '@/lib/line/oa-chat'
import { kidName } from '@/lib/line/kid-name'
import { THAI_WEEKDAYS_FULL } from '@/lib/format'
import type { FamilyCourse } from '@/lib/supabase/services/liff-courses'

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
  const slot = `${THAI_WEEKDAYS_FULL[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${course.startTime}-${course.endTime} น.`
  const tail: Record<Want, string> = {
    same: `สะดวกวัน${slot} เหมือนเดิมค่ะ`,
    change: 'แต่ขอเปลี่ยนวันหรือเวลาค่ะ',
    talk: 'ขอรายละเอียดคอร์สต่อไปก่อนค่ะ',
  }
  const text = `สนใจต่อคอร์สให้${kid} ต่อจาก ${course.subjectName}${course.branchName ? ` (${course.branchName})` : ''} ${tail[want]}`
  return (
    <>
      <DialogHeader>
        <DialogTitle>ต่อคอร์สให้{kid}</DialogTitle>
        <DialogDescription className="sr-only">เลือกวันที่สะดวก แล้วส่งข้อความให้แอดมินทาง LINE</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 text-base">
        <ManBand pose="thumbsup" small="เรียนต่อจาก" big={course.subjectName} />
        <LiffOptions<Want> label="อยากเรียนวันไหน" value={want} onChange={setWant} options={[
          { value: 'same', label: `${slot} เหมือนเดิม` },
          { value: 'change', label: 'ขอเปลี่ยนวันหรือเวลา' },
          { value: 'talk', label: 'ขอคุยรายละเอียดก่อน' },
        ]} />
        <div className="space-y-2">
          <p className="font-semibold">ข้อความที่จะส่งให้แอดมิน</p>
          <p className="rounded-xl bg-foreground/5 px-4 py-3">{text}</p>
        </div>
        <LineButton onClick={() => openOaChat(liff, text)}>ส่งทาง LINE</LineButton>
        <p className="text-center text-muted-foreground">ยังไม่มีค่าใช้จ่าย แอดมินจะตอบกลับในแชท</p>
      </div>
    </>
  )
}
