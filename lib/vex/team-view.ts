// Team data as the parent app shows it (/api/liff/team action "data") + "what is next" for one kid.
// Used by the VEX tab and the home page so both always name the same match and practice.

import type { Practice } from '@/components/vex/practice-calendar'

export interface TeamEvent {
  id: string
  name: string
  dateStart: string
  dateEnd: string | null
  place: string | null
  hasWorldSpot: boolean
  rsvp: 'pend' | 'go' | 'no'
}

export interface TeamMember {
  studentId: string
  kidId: string
  nickname: string
  name: string
  team: {
    id: string
    teamNumber: string
    name: string | null
    level: string
    coachName: string | null
    coachImage: string | null
    notebookUrl: string | null
    notebookSubmitUrl: string | null
    vrSkillsKey: string | null
    teammates: { id: string; nickname: string }[]
  }
  practices: Practice[]
  events: TeamEvent[]
}

export interface TeamData { members: TeamMember[]; parentId: string | null }

export const eventLastDay = (e: TeamEvent) => (e.dateEnd || e.dateStart).slice(0, 10)

export const upcomingEvents = (m: TeamMember, today: string) =>
  m.events.filter((e) => eventLastDay(e) >= today).sort((a, b) => a.dateStart.localeCompare(b.dateStart))

/** next match = the first one the kid has not turned down */
export const nextMatch = (m: TeamMember, today: string) => upcomingEvents(m, today).find((e) => e.rsvp !== 'no') ?? null

/** next practice of this kid (practices hold the whole team); one still waiting for approval counts, the UI says so */
export const nextPractice = (m: TeamMember, today: string) =>
  m.practices
    .filter((p) => p.kid_id === m.kidId && p.status !== 'rejected' && p.practice_date >= today)
    .sort((a, b) => `${a.practice_date} ${a.start_time || ''}`.localeCompare(`${b.practice_date} ${b.start_time || ''}`))[0] ?? null
