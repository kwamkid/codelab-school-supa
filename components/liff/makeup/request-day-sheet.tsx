'use client'

// "ขอนัดวันชดเชย": the parent says which days suit them; the admin books the real slot after the LINE message.

import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LiffOptions, LineButton } from '@/components/liff/parts'
import { getLiffInstance } from '@/lib/line/liff-client'
import { kidName } from '@/lib/line/kid-name'
import { openOaChat } from '@/lib/line/oa-chat'
import { thaiWeekdayDateLabel } from '@/lib/format'

const DAYS = [
  { value: 'evening', label: 'วันธรรมดา ช่วงเย็น' },
  { value: 'sat', label: 'เสาร์' },
  { value: 'sun', label: 'อาทิตย์' },
] as const
type Day = (typeof DAYS)[number]['value']

export interface MakeupRequest { kid: string; subject: string; leaveDate: string }

export function RequestDaySheet({ item, onClose }: { item: MakeupRequest | null; onClose: () => void }) {
  const [day, setDay] = useState<Day>('sat')
  const label = DAYS.find((d) => d.value === day)!.label
  return (
    <Dialog open={!!item} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>ขอนัดวันเรียนชดเชย</DialogTitle>
          <DialogDescription className="sr-only">เลือกวันที่สะดวก แล้วส่งให้แอดมินทาง LINE</DialogDescription>
        </DialogHeader>
        {item && (
          <div className="space-y-4 text-base">
            <div>
              <p className="text-lg font-bold">{item.subject} · {kidName(item.kid)}</p>
              <p className="text-muted-foreground">แทนคาบ {thaiWeekdayDateLabel(item.leaveDate)}</p>
            </div>
            <LiffOptions<Day> label="วันที่สะดวก" options={[...DAYS]} value={day} onChange={setDay} />
            <LineButton onClick={() => openOaChat(getLiffInstance(), `ขอนัดเรียนชดเชย ${item.subject} ของ${kidName(item.kid)} แทนคาบ ${thaiWeekdayDateLabel(item.leaveDate)} สะดวก${label}ค่ะ`)}>
              ส่งให้แอดมินทาง LINE
            </LineButton>
            <p className="text-center text-muted-foreground">แอดมินจะยืนยันวันและครูอีกครั้ง</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
