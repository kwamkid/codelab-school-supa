'use client'

// components/followups/parts.tsx — pieces shared by the phone list and the save-result sheet of /followups.

import { Phone } from 'lucide-react'
import { PersonAvatar } from '@/components/ui/teacher-badge'
import { studentColor } from '@/components/ui/student-badge'
import { useStudentPhotoUrl } from '@/lib/student-photos'
import { nameOf, type AnyRow } from '@/components/followups/model'

export function FollowupAvatar({ row }: { row: AnyRow }) {
  const photo = useStudentPhotoUrl(row.studentImage)
  return <PersonAvatar name={nameOf(row)} imageUrl={photo} size="lg" palette={[studentColor(row.studentName)]} ring="ring-transparent" />
}

export function CallButton({ phone, name }: { phone: string; name: string }) {
  return (
    <a href={`tel:${phone}`} aria-label={`โทรหาผู้ปกครองของ ${name}`} data-tone="green" className="follow-call m-pressable">
      <Phone />
    </a>
  )
}
