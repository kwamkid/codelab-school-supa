// components/teacher/teacher-day.ts — row shape of get_teacher_schedule_range + small shared helpers
// (desktop cards live in app/(admin)/teacher/page.tsx, phone view in teacher-day-phone.tsx).

export interface TeacherStudent {
  id: string
  nickname: string
  name: string
}

export interface TeacherScheduleItem {
  schedule_id: string
  class_id: string
  type: 'class' | 'makeup' | 'trial'
  subject_name: string
  subject_color: string
  class_name: string
  class_code: string
  start_time: string
  end_time: string
  enrolled_count: number | null
  max_students: number | null
  session_number: number | null
  total_sessions: number | null
  schedule_status: string
  room_name: string
  branch_name: string
  subject_id: string | null
  material_id: string | null
  students: TeacherStudent[]
}

export interface ScheduleDay {
  date: string
  items: TeacherScheduleItem[]
}

export const studentNames = (it: TeacherScheduleItem) => it.students.map((s) => s.nickname || s.name).join(', ')

export const sessionText = (it: TeacherScheduleItem) =>
  it.session_number == null ? '' : `ครั้งที่ ${it.session_number}${it.total_sessions != null ? `/${it.total_sessions}` : ''}`
