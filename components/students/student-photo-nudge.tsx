'use client'

// components/students/student-photo-nudge.tsx — amber "ยังไม่มีรูป" chip for a
// student without a photo; tap = open the photo picker dialog. Renders nothing
// once the student has a photo (also right after an upload).
//
//   <StudentPhotoNudge studentId={s.id} photo={s.profileImage} name={s.name} nickname={s.nickname} />

import { useState } from 'react'
import { Camera } from 'lucide-react'
import { Pill } from '@/components/ui/pill'
import { StudentPhotoDialog } from '@/components/students/student-photo-picker'

export function StudentPhotoNudge({ studentId, photo, name, nickname, onChange }: {
  studentId: string
  photo?: string | null
  name?: string
  nickname?: string | null
  onChange?: (path: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState<string | null>(photo || null)
  if (current && !open) return null
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(true) }}
        className="press-flat inline-flex rounded-full"
      >
        <Pill tone="amber" size="sm">
          <Camera className="h-3.5 w-3.5" />ยังไม่มีรูป
        </Pill>
      </button>
      <StudentPhotoDialog
        open={open}
        onOpenChange={setOpen}
        student={{ id: studentId, name: name || nickname || 'นักเรียน', nickname, profileImage: current }}
        onChange={(path) => { setCurrent(path); onChange?.(path) }}
      />
    </>
  )
}
