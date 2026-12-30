'use client'

// components/reports/availability/availability-phone.tsx — "ห้องว่าง" / "ครูว่าง" tabs on phones:
// one card per room or teacher, free hours first, then what fills the rest. Same slots as the desktop bars.

import { Phone } from 'lucide-react'
import { Pill, type PillTone } from '@/components/ui/pill'
import { TeacherBadge } from '@/components/ui/teacher-badge'
import type { Room, Subject, Teacher } from '@/types/models'

interface Slot { startTime: string; endTime: string; available: boolean }

interface BusySlot {
  type: 'class' | 'makeup' | 'trial'
  name: string
  startTime: string
  endTime: string
  roomId?: string
  roomName?: string
  teacherId?: string
  subjectId?: string
  sessionNumber?: number
  totalSessions?: number
  isCompleted?: boolean
}

function freeRanges(slots: Slot[]) {
  const out: { start: string; end: string }[] = []
  for (const s of slots) {
    if (!s.available) continue
    const last = out[out.length - 1]
    if (last && last.end === s.startTime) last.end = s.endTime
    else out.push({ start: s.startTime, end: s.endTime })
  }
  return out
}

function kindOf(b: BusySlot): { label: string; tone: PillTone } | null {
  if (b.type === 'makeup') return { label: 'เรียนชดเชย', tone: 'violet' }
  if (b.type === 'trial') return { label: 'ทดลองเรียน', tone: 'orange' }
  return b.isCompleted ? { label: 'จบแล้ว', tone: 'gray' } : null
}

function AvailabilityCard({ head, slots, busy, subjects, place }: {
  head: React.ReactNode
  slots: Slot[]
  busy: BusySlot[]
  subjects: Subject[]
  /** second line of a busy row: the teacher (room card) or the room (teacher card) */
  place: (b: BusySlot) => string | undefined
}) {
  const free = freeRanges(slots)
  return (
    <article className="soft-card py-3.5">
      {head}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {free.length === 0 ? <Pill tone="gray">ไม่ว่างทั้งวัน</Pill> : (
          <>
            <span className="text-muted-foreground">ว่าง</span>
            {free.map((f) => <Pill key={f.start} tone="green"><span className="num">{f.start}-{f.end}</span></Pill>)}
          </>
        )}
      </div>
      {busy.length > 0 && (
        <div className="mt-2 border-t border-border">
          {busy.map((b, i) => {
            const kind = kindOf(b)
            const subject = subjects.find((s) => s.id === b.subjectId)?.name
            const session = b.type === 'class' && b.sessionNumber && b.totalSessions ? `ครั้งที่ ${b.sessionNumber}/${b.totalSessions}` : null
            return (
              <div key={`${b.startTime}-${b.name}-${i}`} className="agenda-row">
                <div className="agenda-main !py-2.5">
                  <span className="agenda-time">
                    <span className="agenda-start num">{b.startTime.slice(0, 5)}</span>
                    <span className="agenda-end num">{b.endTime.slice(0, 5)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 break-words font-medium">{b.type === 'class' ? subject || b.name : b.name}</span>
                      {kind && <Pill tone={kind.tone} size="sm">{kind.label}</Pill>}
                    </span>
                    <span className="block text-sm text-muted-foreground">{[place(b), session].filter(Boolean).join(' · ')}</span>
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </article>
  )
}

export function RoomAvailabilityPhone({ rows, busySlots, teachers, subjects }: {
  rows: { room: Room; slots: Slot[] }[]
  busySlots: BusySlot[]
  teachers: Teacher[]
  subjects: Subject[]
}) {
  if (rows.length === 0) return <p className="soft-card soft-card-note">ไม่มีห้องเรียนในสาขานี้</p>
  return (
    <div className="space-y-3">
      {rows.map(({ room, slots }) => {
        const used = slots.filter((s) => !s.available).length
        return (
          <AvailabilityCard
            key={room.id}
            slots={slots}
            busy={busySlots.filter((b) => b.roomId === room.id)}
            subjects={subjects}
            place={(b) => {
              const t = teachers.find((x) => x.id === b.teacherId)
              return t && `ครู ${t.nickname || t.name}`
            }}
            head={
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold leading-snug">{room.name}</h2>
                  <p className="text-sm text-muted-foreground">จุ <span className="num">{room.capacity}</span> คน{room.floor && ` · ชั้น ${room.floor}`}</p>
                </div>
                <p className="shrink-0 text-sm text-muted-foreground">ใช้งาน <b className="num text-lg text-foreground">{slots.length ? Math.round((used / slots.length) * 100) : 0}%</b></p>
              </div>
            }
          />
        )
      })}
    </div>
  )
}

export function TeacherAvailabilityPhone({ rows, busySlots, subjects }: {
  rows: { teacher: Teacher; slots: Slot[] }[]
  busySlots: BusySlot[]
  subjects: Subject[]
}) {
  if (rows.length === 0) return <p className="soft-card soft-card-note">ไม่มีครูในสาขานี้</p>
  return (
    <div className="space-y-3">
      {rows.map(({ teacher, slots }) => (
        <AvailabilityCard
          key={teacher.id}
          slots={slots}
          busy={busySlots.filter((b) => b.teacherId === teacher.id)}
          subjects={subjects}
          place={(b) => b.roomName && `ห้อง ${b.roomName}`}
          head={
            <div className="flex items-center justify-between gap-3">
              <TeacherBadge name={teacher.nickname || teacher.name} imageUrl={teacher.profileImage} />
              {teacher.phone && (
                <a href={`tel:${teacher.phone}`} className="tone-btn m-pressable" data-tone="green" aria-label={`โทรหาครู ${teacher.nickname || teacher.name}`}>
                  <Phone className="size-5" />
                </a>
              )}
            </div>
          }
        />
      ))}
    </div>
  )
}
