'use client'

// VEX Team → EN Submit
// หน้ารวมลิงก์ Engineering Notebook ของทุกทีมไว้ที่เดียว สำหรับตอนนั่งกรอกฟอร์ม
// ส่งจริง: กดคัดลอกลิงก์ PDF ทีละทีมแล้ววางในฟอร์มได้เลย ไม่ต้องไล่เปิดทีละทีม
//
// แอดมินแก้ลิงก์ได้ทันทีในตาราง (รวบรวมลิงก์จากหลายทีมรวดเดียว) — ครูดูอย่างเดียว

import { useEffect, useState, useCallback, useMemo } from 'react'
import { authFetch } from '@/lib/auth-fetch'
import { toast } from 'sonner'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SearchInput } from '@/components/ui/search-input'
import { StatusFilterTabs, type StatusFilterTab } from '@/components/ui/status-filter-tabs'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { PageLoading } from '@/components/ui/loading'
import { Tooltip } from '@/components/ui/tooltip'
import { TeacherBadge } from '@/components/ui/teacher-badge'
import { LevelBadge } from '@/components/vex/level-badge'
import { useBranch } from '@/contexts/BranchContext'
import { useAuth } from '@/hooks/useAuth'
import { LEVELS, type Level } from '@/lib/vex/types'
import { cn } from '@/lib/utils'
import { SeasonSelect, currentSeasonCode, type SeasonOption } from '@/components/vex/season-select'
import { BookOpen, Copy, ExternalLink, FileCheck2, Check, Loader2, Pencil, X } from 'lucide-react'
import { BranchBadge } from '@/components/ui/branch-badge'

interface TeamRow {
  id: string
  team_number: string
  name: string | null
  level: Level
  branch_id: string | null
  branchName?: string | null
  coachName?: string | null
  coachImage?: string | null
  notebook_url?: string | null
  notebook_submit_url?: string | null
  kids?: { id: string; nickname: string }[]
}

function CopyButton({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Tooltip label={`คัดลอก${label}`}>
      <Button
        variant="outline"
        size="icon"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            setCopied(true)
            toast.success(`คัดลอก${label}แล้ว`)
            setTimeout(() => setCopied(false), 1500)
          } catch {
            toast.error('คัดลอกไม่สำเร็จ')
          }
        }}
        className="shrink-0"
      >
        {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
      </Button>
    </Tooltip>
  )
}

/** โดเมนสั้น ๆ ไว้โชว์แทน URL ยาว ๆ (ตัวเต็มอยู่ใน tooltip) */
function prettyUrl(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/**
 * ช่องลิงก์ 1 ช่อง
 * - มีลิงก์แล้ว → ปุ่ม คัดลอก / เปิด / แก้ (ไม่กินความกว้างตาราง)
 * - ยังไม่มี (หรือกดแก้) → ช่องกรอก + ปุ่มบันทึก
 * - ครู → ลิงก์ + ปุ่มคัดลอก อย่างเดียว
 */
function LinkCell({
  url,
  placeholder,
  emptyText,
  color,
  canManage,
  saving,
  onSave,
}: {
  url: string | null | undefined
  placeholder: string
  emptyText: string
  color: string
  canManage: boolean
  saving: boolean
  onSave: (value: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(url || '')
  useEffect(() => {
    setDraft(url || '')
    setEditing(false)
  }, [url])
  const dirty = draft.trim() !== (url || '')

  if (url && (!canManage || !editing)) {
    return (
      <div className="flex items-center gap-1">
        <CopyButton url={url} label="ลิงก์" />
        <Tooltip label="เปิดในแท็บใหม่">
          <Button asChild variant="outline" size="icon" className="shrink-0">
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
        </Tooltip>
        {canManage && (
          <Tooltip label="แก้ไขลิงก์">
            <Button variant="ghost" size="icon" className="shrink-0" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4 text-gray-400" />
            </Button>
          </Tooltip>
        )}
        <Tooltip label={url}>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className={cn('truncate text-sm hover:underline', color)}
          >
            {prettyUrl(url)}
          </a>
        </Tooltip>
      </div>
    )
  }

  if (!canManage) return <span className="text-base text-gray-400">{emptyText}</span>

  return (
    <div className="flex items-center gap-1">
      <Input
        value={draft}
        placeholder={placeholder}
        autoFocus={editing}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && dirty) onSave(draft.trim())
          if (e.key === 'Escape') {
            setDraft(url || '')
            setEditing(false)
          }
        }}
        className="h-10 min-w-0 text-base"
      />
      <Tooltip label="บันทึก">
        <Button size="icon" onClick={() => onSave(draft.trim())} disabled={!dirty || saving} className="shrink-0">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        </Button>
      </Tooltip>
      {editing && (
        <Tooltip label="ยกเลิก">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={() => {
              setDraft(url || '')
              setEditing(false)
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </Tooltip>
      )}
    </div>
  )
}

export default function VexNotebooksPage() {
  const { selectedBranchId } = useBranch()
  const { adminUser } = useAuth()
  const canManage = adminUser?.role === 'super_admin' || adminUser?.role === 'branch_admin'

  const [teams, setTeams] = useState<TeamRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'pending'>('all')
  const [levelFilter, setLevelFilter] = useState<Level | 'all'>('all')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [seasons, setSeasons] = useState<SeasonOption[]>([])
  const [season, setSeason] = useState('') // '' = current (server default)

  const load = useCallback(async () => {
    try {
      const res = await authFetch(`/api/admin/vex/teams${season ? `?season=${season}` : ''}`)
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'โหลดทีมไม่สำเร็จ')
        return
      }
      setTeams(data.teams || [])
      setSeasons(data.seasons || [])
      if (!season) setSeason(currentSeasonCode(data.seasons || []))
    } catch {
      toast.error('เกิดข้อผิดพลาด')
    } finally {
      setLoading(false)
    }
  }, [season])

  useEffect(() => {
    load()
  }, [load])

  const saveLink = async (team: TeamRow, field: 'notebook_url' | 'notebook_submit_url', value: string) => {
    setSavingId(team.id)
    try {
      const res = await authFetch(`/api/admin/vex/teams/${team.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value || null }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'บันทึกไม่สำเร็จ (ตรวจว่าเป็นลิงก์ที่ถูกต้อง)')
        return
      }
      toast.success('บันทึกลิงก์แล้ว')
      setTeams((prev) => prev.map((t) => (t.id === team.id ? { ...t, [field]: value || null } : t)))
    } catch {
      toast.error('เกิดข้อผิดพลาด')
    } finally {
      setSavingId(null)
    }
  }

  // สาขาจากแถบบน → ระดับ → ค้นหา (นับสถานะจากขอบเขตนี้ ไม่รวมตัวกรองสถานะ)
  const scoped = useMemo(() => {
    const q = search.trim().toLowerCase()
    return teams
      .filter((t) => !selectedBranchId || t.branch_id === selectedBranchId)
      .filter((t) => levelFilter === 'all' || t.level === levelFilter)
      .filter((t) => !q || t.team_number.toLowerCase().includes(q) || (t.name || '').toLowerCase().includes(q))
      .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.team_number.localeCompare(b.team_number))
  }, [teams, selectedBranchId, levelFilter, search])

  const counts = useMemo(
    () => ({
      submitted: scoped.filter((t) => !!t.notebook_submit_url).length,
      pending: scoped.filter((t) => !t.notebook_submit_url).length,
      all: scoped.length,
    }),
    [scoped]
  )

  // ลำดับเริ่มต้น = ระดับ→เลขทีม (จาก scoped) — กดหัวคอลัมน์เพื่อเรียงอื่น
  const rows = useMemo(
    () =>
      statusFilter === 'submitted'
        ? scoped.filter((t) => !!t.notebook_submit_url)
        : statusFilter === 'pending'
          ? scoped.filter((t) => !t.notebook_submit_url)
          : scoped,
    [scoped, statusFilter]
  )

  const columns: DataTableColumn<TeamRow>[] = [
    {
      key: 'team', label: 'เลขทีม', alwaysVisible: true, defaultWidth: 150, sortValue: (t) => t.team_number,
      render: (t) => (
        // เลขทีมบรรทัดบน / ระดับ+สาขาบรรทัดล่าง — กันโลโก้ VEX ชนตัวเลข
        <div className="flex flex-col gap-1">
          <span className="text-xl font-bold leading-none">{t.team_number}</span>
          <span className="flex items-center gap-2 text-sm text-gray-400">
            <LevelBadge level={t.level} logoHeight={15} className="border-0 bg-transparent px-0 py-0" />
            {!selectedBranchId && t.branchName && <BranchBadge name={t.branchName} size="sm" />}
          </span>
        </div>
      ),
    },
    {
      key: 'name', label: 'ชื่อทีม', defaultWidth: 150, sortValue: (t) => t.name || '',
      render: (t) => (t.name ? <span className="text-lg font-semibold">{t.name}</span> : <span className="text-base text-gray-400">—</span>),
    },
    {
      key: 'members', label: 'สมาชิกทีม', defaultWidth: 200, sortValue: (t) => t.kids?.length ?? 0, cellClassName: 'whitespace-normal',
      render: (t) =>
        t.kids?.length ? (
          <div className="text-base">
            <span className="text-gray-400">{t.kids.length} คน</span>{' '}
            <span className="text-gray-700">{t.kids.map((k) => k.nickname).join(', ')}</span>
          </div>
        ) : (
          <span className="text-base text-gray-400">ยังไม่มีสมาชิก</span>
        ),
    },
    {
      key: 'coach', label: 'ครูผู้ดูแล', defaultWidth: 130, sortValue: (t) => t.coachName,
      render: (t) =>
        t.coachName ? (
          <TeacherBadge name={t.coachName} imageUrl={t.coachImage} size="md" />
        ) : (
          <span className="text-base text-amber-600">ยังไม่ระบุ</span>
        ),
    },
    {
      key: 'notebook_url', label: 'ฉบับกำลังทำ', labelIcon: <BookOpen className="h-4 w-4 text-blue-600" />,
      defaultWidth: 220, stopPropagation: true, sortValue: (t) => t.notebook_url,
      render: (t) => (
        <LinkCell
          url={t.notebook_url}
          placeholder="ลิงก์ Canva / Slides"
          emptyText="ยังไม่มี"
          color="text-blue-600"
          canManage={canManage}
          saving={savingId === t.id}
          onSave={(v) => saveLink(t, 'notebook_url', v)}
        />
      ),
    },
    {
      key: 'notebook_submit_url', label: 'ฉบับส่ง (PDF)', labelIcon: <FileCheck2 className="h-4 w-4 text-green-700" />,
      alwaysVisible: true, defaultWidth: 220, stopPropagation: true, sortValue: (t) => t.notebook_submit_url,
      render: (t) => (
        <LinkCell
          url={t.notebook_submit_url}
          placeholder="ลิงก์ PDF บน Google Drive"
          emptyText="ยังไม่ส่ง"
          color="text-green-700"
          canManage={canManage}
          saving={savingId === t.id}
          onSave={(v) => saveLink(t, 'notebook_submit_url', v)}
        />
      ),
    },
  ]

  const tabs: StatusFilterTab[] = [
    { value: 'pending', label: 'ยังไม่ส่ง PDF', count: counts.pending, activeBg: 'bg-amber-500', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-700', inactiveCount: 'text-amber-700', always: true },
    { value: 'submitted', label: 'ส่ง PDF แล้ว', count: counts.submitted, activeBg: 'bg-green-600', inactiveBg: 'bg-green-50', inactiveLabel: 'text-green-700', inactiveCount: 'text-green-700', always: true },
    { value: 'all', label: 'ทุกทีม', count: counts.all, activeBg: 'bg-gray-700', inactiveBg: 'bg-gray-100', inactiveLabel: 'text-gray-600', inactiveCount: 'text-gray-700', always: true, separatorBefore: true },
  ]

  if (loading) return <PageLoading />

  return (
    <div className="p-4 sm:p-6 text-base">
      <PageHeader
        title="EN Submit"
        icon={FileCheck2}
        iconColor="text-red-600"
        description="รวมลิงก์ Engineering Notebook ของทุกทีม — คัดลอกลิงก์ PDF ไปวางในฟอร์มส่งได้เลย"
        backHref="/vexteam"
      />

      <div className="space-y-4">
        <StatusFilterTabs tabs={tabs} value={statusFilter} onChange={(v) => setStatusFilter(v as any)} />

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="ค้นหาหมายเลข/ชื่อทีม"
            className="w-full sm:max-w-sm"
          />
          <SeasonSelect seasons={seasons} value={season} onChange={setSeason} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setLevelFilter('all')}
              className={cn(
                'px-3 py-1.5 rounded-md border text-sm font-medium transition',
                levelFilter === 'all' ? 'border-primary bg-primary/5 text-primary' : 'border-input text-gray-600 hover:bg-gray-50'
              )}
            >
              ทุกระดับ
            </button>
            {LEVELS.filter((lv) => teams.some((t) => t.level === lv)).map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setLevelFilter(lv)}
                className={cn(
                  'px-2 py-1 rounded-md border transition',
                  levelFilter === lv ? 'border-primary bg-primary/5' : 'border-input hover:bg-gray-50'
                )}
              >
                <LevelBadge level={lv} className="border-0 bg-transparent px-0 py-0" />
              </button>
            ))}
          </div>
        </div>

        <DataTable
          storageKey="vex-notebooks"
          columns={columns}
          data={rows}
          getRowId={(t) => t.id}
          rowClassName={(t) => cn(!t.notebook_submit_url && 'bg-amber-50/40')}
          emptyIcon={BookOpen}
          emptyMessage="ไม่พบทีม"
          emptyDescription="ลองเปลี่ยนตัวกรองหรือคำค้นหา"
        />
      </div>
    </div>
  )
}
