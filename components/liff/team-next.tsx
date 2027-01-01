'use client'

// VEX team at a glance: next match and next practice of one kid. Same block on the home page and the VEX tab.

import { CalendarDays, ChevronRight, Trophy } from 'lucide-react'
import { Pill } from '@/components/ui/pill'
import { bangkokToday, daysAwayLabel, thaiDateRangeLabel, thaiWeekdayDateLabel } from '@/lib/format'
import { eventLastDay, nextMatch, nextPractice, type TeamMember } from '@/lib/vex/team-view'
import { tr } from '@/lib/i18n/parent'

function Row({ icon: Icon, tone, label, main, text, end, onClick }: {
  icon: typeof Trophy; tone: string; label: string; main: string; text?: string; end?: React.ReactNode; onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick} className="soft-row press-flat">
      <span className="tone-icon" data-tone={tone}><Icon /></span>
      <span className="ml-1 min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 text-muted-foreground">{label}{end}</span>
        <span className="block font-semibold">{main}</span>
        {text && <span className="block text-muted-foreground">{text}</span>}
      </span>
      <ChevronRight className="soft-row-chevron" />
    </button>
  )
}

export function TeamNext({ member, onMatch, onPractice }: { member: TeamMember; onMatch: () => void; onPractice: () => void }) {
  const today = bangkokToday()
  const match = nextMatch(member, today)
  const practice = nextPractice(member, today)
  const time = practice?.start_time ? tr(' {0}{1} น.', practice.start_time.slice(0, 5), practice.end_time ? `-${practice.end_time.slice(0, 5)}` : '') : ''
  return (
    <div className="soft-card">
      <Row
        icon={Trophy} tone="yellow" label={tr('แข่งครั้งถัดไป')} onClick={onMatch}
        main={match ? match.name : tr('ยังไม่มีรายการแข่ง')}
        text={match ? `${thaiDateRangeLabel(match.dateStart.slice(0, 10), eventLastDay(match))} · ${daysAwayLabel(match.dateStart.slice(0, 10), today)}` : undefined}
        end={match && (match.rsvp === 'go' ? <Pill tone="green">{tr('ไป')}</Pill> : <Pill tone="amber">{tr('ยังไม่ได้ตอบรับ')}</Pill>)}
      />
      <Row
        icon={CalendarDays} tone="blue" label={tr('ซ้อมครั้งถัดไป')} onClick={onPractice}
        main={practice ? `${thaiWeekdayDateLabel(practice.practice_date)}${time}` : tr('ยังไม่ได้นัดซ้อม')}
        text={practice ? daysAwayLabel(practice.practice_date, today) : tr('แตะเพื่อจองวันซ้อม')}
        end={practice?.status === 'proposed' && <Pill tone="amber">{tr('รออนุมัติ')}</Pill>}
      />
    </div>
  )
}
