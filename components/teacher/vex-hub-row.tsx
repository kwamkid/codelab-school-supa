'use client'

// Teacher home: one tap to VEX Hub with the teams this teacher coaches. Hidden for teachers without a team.

import { ChevronRight } from 'lucide-react'
import { useAdminJson } from '@/hooks/useAdminJson'
import { vexHubLink, type HubTeam } from '@/lib/vex/hub-link'

export function VexHubRow({ teacherId }: { teacherId?: string }) {
  const { data } = useAdminJson<{ teams: HubTeam[] }>(teacherId ? `/api/teacher/vex-teams?teacherId=${teacherId}` : null, 'โหลดทีม VEX ไม่สำเร็จ')
  const teams = data?.teams ?? []
  if (!teams.length) return null
  return (
    <a href={vexHubLink(teams)} target="_blank" rel="noopener" className="soft-card flex items-center gap-3 py-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/apps/vex-hub.png" alt="" className="app-icon" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">ผลแข่งทีมที่ดูแล</span>
        <span className="block truncate text-muted-foreground">{teams.map((t) => t.team_number).join(' · ')}</span>
      </span>
      <ChevronRight className="soft-row-chevron" />
    </a>
  )
}
