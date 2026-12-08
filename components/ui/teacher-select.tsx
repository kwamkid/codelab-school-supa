'use client'

// Shared teacher picker: FormSelect (searchable when >7) with each teacher's
// avatar (profile photo → Google avatar → coloured initials, via
// get_active_teachers_with_avatar). Use this for every "choose a teacher"
// filter instead of building options by hand.

import { useEffect, useMemo, useState } from 'react'
import { FormSelect, type FormSelectOption } from '@/components/ui/form-select'
import { TeacherAvatar } from '@/components/ui/teacher-badge'
import { getActiveTeachers } from '@/lib/services/teachers'
import type { Teacher } from '@/types/models'

export function TeacherSelect({
  value,
  onValueChange,
  branchId,
  placeholder = 'เลือกครู',
  className,
}: {
  value: string
  onValueChange: (teacherId: string, teacher?: Teacher) => void
  /** only teachers available at this branch */
  branchId?: string | null
  placeholder?: string
  className?: string
}) {
  const [teachers, setTeachers] = useState<Teacher[]>([])

  useEffect(() => {
    let active = true
    getActiveTeachers(branchId || undefined)
      .then((t) => { if (active) setTeachers(t) })
      .catch(() => {})
    return () => { active = false }
  }, [branchId])

  const options = useMemo<FormSelectOption[]>(
    () =>
      teachers
        .map((t) => {
          const label = t.nickname || t.name
          return {
            value: t.id,
            label,
            hint: t.nickname && t.name !== t.nickname ? t.name : undefined,
            icon: <TeacherAvatar name={label} imageUrl={t.profileImage} />,
          }
        })
        .sort((a, b) => a.label.localeCompare(b.label, 'th')),
    [teachers]
  )

  return (
    <FormSelect
      value={value}
      onValueChange={(id) => onValueChange(id, teachers.find((t) => t.id === id))}
      options={options}
      placeholder={placeholder}
      searchPlaceholder="ค้นหาครู..."
      className={className}
    />
  )
}
