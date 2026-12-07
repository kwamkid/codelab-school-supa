'use client'

// Teams list: search (team/kid) + level filter with per-level counts, each team
// card shows kids + the two public-link copy buttons.

import { useEffect, useState, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { authFetch } from '@/lib/auth-fetch'
import { toast } from 'sonner'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { TeacherBadge } from '@/components/ui/teacher-badge'
import { PageLoading } from '@/components/ui/loading'
import { EmptyState } from '@/components/ui/empty-state'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'
import { Copy, Users, UserPlus, Pencil, Trash2, X, MessageCircle, BookOpen, ExternalLink, FileCheck2, Check, Gamepad2} from 'lucide-react'
import { Tooltip } from '@/components/ui/tooltip'
import { LEVELS, type Level } from '@/lib/vex/types'
import { LevelBadge } from '@/components/vex/level-badge'
import { SearchInput } from '@/components/ui/search-input'
import { FormSelect } from '@/components/ui/form-select'
import { Pill } from '@/components/ui/pill'
import { useBranch } from '@/contexts/BranchContext'
import { useAuth } from '@/hooks/useAuth'
import { CreateTeamForm } from './create-team-form'
import { EditTeamForm } from './edit-team-form'
import { AddStudentsDialog } from './add-students-dialog'

interface KidRow {
  id: string
  nickname: string
  student_id?: string | null
  hasLine?: boolean
}
interface TeamRow {
  id: string
  team_number: string
  name: string | null
  level: Level
  season: string
  branch_id: string | null
  branchName?: string | null
  coach_teacher_id?: string | null
  coachName?: string | null
  coachImage?: string | null
  notebook_url?: string | null
  notebook_submit_url?: string | null
  vr_skills_key?: string | null
  eventLink: string | null
  practiceLink: string | null
  kids: KidRow[]
}

function publicUrl(kind: 'e' | 'p', slug: string) {
  // With the "Team" LIFF app configured (endpoint = /team), hand out
  // liff.line.me links: inside LINE they authenticate silently — no login
  // screen, no bounce to the parent portal.
  const vexLiffId = process.env.NEXT_PUBLIC_VEX_LIFF_ID
  // ?li=1 marks "arrived via the LIFF deep link" so the page's upgrade gate
  // won't bounce it back to liff.line.me (redirect-loop guard).
  if (vexLiffId) return `https://liff.line.me/${vexLiffId}/${kind}/${slug}?li=1`
  if (typeof window === 'undefined') return `/team/${kind}/${slug}`
  return `${window.location.origin}/team/${kind}/${slug}`
}

/** ปุ่มคัดลอกไอคอนล้วน — ใช้ข้างลิงก์ Notebook (ติ๊กถูกสั้น ๆ ให้รู้ว่าคัดลอกแล้ว) */
function CopyIconButton({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Tooltip label={`คัดลอก${label}`}>
      <button
        type="button"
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
        className="text-gray-400 hover:text-gray-700 transition"
        aria-label={`คัดลอก${label}`}
      >
        {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
      </button>
    </Tooltip>
  )
}

function CopyLinkButton({ label, url }: { label: string; url: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(`คัดลอกลิงก์${label}แล้ว`)
    } catch {
      toast.error('คัดลอกไม่สำเร็จ')
    }
  }
  return (
    // Icon-only on mobile (the two text buttons were shoving the team number
    // off the card at 390px); the tooltip carries the label there.
    <Tooltip label={label}>
      <Button variant="outline" size="sm" onClick={copy} className="gap-1">
        <Copy className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{label}</span>
      </Button>
    </Tooltip>
  )
}

export function TeamsTab() {
  const { selectedBranchId } = useBranch()
  const { adminUser } = useAuth()
  // ครูเข้าดูได้อย่างเดียว — สร้าง/แก้/ลบทีม, เพิ่ม-ลบสมาชิก, ลิงก์ทีม เป็นของแอดมิน
  const canManage = adminUser?.role === 'super_admin' || adminUser?.role === 'branch_admin'
  const [teams, setTeams] = useState<TeamRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState<Level | 'all'>('all')
  // a team number is valid for one season → show the current season's teams by default
  const [seasons, setSeasons] = useState<{ code: string; name: string; current: boolean }[]>([])
  const [season, setSeason] = useState('')

  // Per-card actions
  const [editTeam, setEditTeam] = useState<TeamRow | null>(null)
  const [deleteTeam, setDeleteTeam] = useState<TeamRow | null>(null)
  const [addToTeam, setAddToTeam] = useState<TeamRow | null>(null)
  const [removeKid, setRemoveKid] = useState<{ team: TeamRow; kid: KidRow } | null>(null)
  const [busy, setBusy] = useState(false)

  const loadTeams = useCallback(async () => {
    const res = await authFetch('/api/admin/vex/teams')
    const data = await res.json()
    if (res.ok) {
      setTeams(data.teams || [])
      setSeasons(data.seasons || [])
      setSeason((cur) => cur || (data.seasons || []).find((s: any) => s.current)?.code || '')
    }
    else toast.error(data.error || 'โหลดทีมไม่สำเร็จ')
    setLoading(false)
  }, [])

  const doDeleteTeam = async () => {
    if (!deleteTeam) return
    setBusy(true)
    try {
      const res = await authFetch(`/api/admin/vex/teams/${deleteTeam.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) return toast.error(data.error || 'ลบทีมไม่สำเร็จ')
      toast.success('ลบทีมแล้ว')
      setDeleteTeam(null)
      loadTeams()
    } catch {
      toast.error('เกิดข้อผิดพลาด')
    } finally {
      setBusy(false)
    }
  }

  const doRemoveKid = async () => {
    if (!removeKid) return
    setBusy(true)
    try {
      const res = await authFetch(
        `/api/admin/vex/teams/${removeKid.team.id}/kids?kidId=${removeKid.kid.id}`,
        { method: 'DELETE' }
      )
      const data = await res.json()
      if (!res.ok) return toast.error(data.error || 'ลบนักเรียนไม่สำเร็จ')
      toast.success('ลบออกจากทีมแล้ว')
      setRemoveKid(null)
      loadTeams()
    } catch {
      toast.error('เกิดข้อผิดพลาด')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    loadTeams()
  }, [loadTeams])

  // Scope to the top-bar branch first (empty selectedBranchId = all branches).
  const branchTeams = useMemo(
    () => teams.filter((t) => (!selectedBranchId || t.branch_id === selectedBranchId) && (!season || t.season === season)),
    [teams, selectedBranchId, season]
  )

  const countByLevel = useMemo(() => {
    const m = new Map<Level, number>()
    for (const t of branchTeams) m.set(t.level, (m.get(t.level) || 0) + 1)
    return m
  }, [branchTeams])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return branchTeams.filter((t) => {
      if (levelFilter !== 'all' && t.level !== levelFilter) return false
      if (!q) return true
      const inTeam = t.team_number.toLowerCase().includes(q) || (t.name || '').toLowerCase().includes(q)
      const inKid = t.kids.some((k) => k.nickname.toLowerCase().includes(q))
      return inTeam || inKid
    })
  }, [branchTeams, search, levelFilter])

  if (loading) return <PageLoading />

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="ค้นหาชื่อทีม หรือชื่อเด็ก"
          className="w-full sm:max-w-sm"
        />
        <div className="flex items-center gap-2">
          <FormSelect
            value={season}
            onValueChange={setSeason}
            options={seasons.map((s) => ({ value: s.code, label: `ซีซั่น ${s.code}${s.current ? ' (ปัจจุบัน)' : ''}` }))}
            className="w-56"
          />
          {/* รวมลิงก์ Notebook ทุกทีมไว้ copy ตอนกรอกฟอร์มส่ง (ครูก็เปิดดูได้) */}
          <Button asChild variant="outline">
            <Link href="/vexteam/notebooks">
              <FileCheck2 className="h-4 w-4 mr-2" /> EN Submit
            </Link>
          </Button>
          {canManage && <CreateTeamForm onCreated={loadTeams} />}
        </div>
      </div>

      {branchTeams.length === 0 ? (
        <EmptyState icon={Users} title={`ยังไม่มีทีมในซีซั่น ${season}`} description="ซีซั่นใหม่ = สร้างทีมใหม่ (ใช้เลขทีมเดิมได้)" />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setLevelFilter('all')}
              className={cn(
                'px-3 py-1.5 rounded-md border text-sm font-medium transition',
                levelFilter === 'all'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-input text-gray-600 hover:bg-gray-50'
              )}
            >
              ทั้งหมด ({branchTeams.length})
            </button>
            {LEVELS.filter((lv) => (countByLevel.get(lv) || 0) > 0).map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setLevelFilter(lv)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-sm font-medium transition',
                  levelFilter === lv ? 'border-primary bg-primary/5' : 'border-input bg-white hover:bg-gray-50'
                )}
              >
                <LevelBadge level={lv} logoHeight={18} className="border-0 bg-transparent px-0 py-0" />
                <span className="text-gray-600">({countByLevel.get(lv) || 0})</span>
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon={Users} title="ไม่พบทีม" description="ลองเปลี่ยนคำค้นหาหรือระดับ" />
          ) : (
            <div className="grid gap-3">
              {filtered.map((t) => (
                // py-0: shared Card's py-6 + CardContent p-4 double the
                // vertical padding otherwise.
                <Card key={t.id} className="py-0">
                  <CardContent className="p-4 space-y-3">
                    {/* Header row: name + branch + level + actions */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Level logo leads the row — program identity first */}
                          <LevelBadge level={t.level} logoHeight={24} />
                          <span className="font-semibold text-lg">{t.team_number}</span>
                          {t.name && <span className="text-gray-500">— {t.name}</span>}
                          <Pill tone="gray">ซีซั่น {t.season}</Pill>
                          {!selectedBranchId && t.branchName && (
                            <Badge variant="outline" className="text-[10px] text-gray-500">{t.branchName}</Badge>
                          )}
                        </div>
                        {/* ครู / Notebook 2 เล่ม / VR key — วางเป็นคอลัมน์ที่ตรงกันทุกการ์ด
                            กวาดตาลงมาแล้วเห็นทันทีว่าทีมไหนยังขาดอะไร (เดิมเรียงต่อกัน
                            เป็นแถวเดียวจนอ่านยาก) */}
                        <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-1.5 text-sm">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            {t.coachName ? (
                              <>
                                <span className="text-gray-500 shrink-0">ครู:</span>
                                <TeacherBadge name={t.coachName} imageUrl={t.coachImage} size="sm" />
                              </>
                            ) : (
                              <span className="text-amber-600">ยังไม่ระบุครู</span>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1 min-w-0">
                          {t.notebook_url ? (
                            <>
                              <a
                                href={t.notebook_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 hover:underline"
                              >
                                <BookOpen className="h-4 w-4" /> Notebook (กำลังทำ)
                                <ExternalLink className="h-3 w-3" />
                              </a>
                              <CopyIconButton url={t.notebook_url} label="ลิงก์เล่มกำลังทำ" />
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-gray-400">
                              <BookOpen className="h-4 w-4" /> ยังไม่มีเล่มกำลังทำ
                            </span>
                          )}
                          </span>
                          <span className="inline-flex items-center gap-1 min-w-0">
                          {t.notebook_submit_url ? (
                            <>
                              <a
                                href={t.notebook_submit_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-green-700 hover:text-green-800 hover:underline"
                              >
                                <FileCheck2 className="h-4 w-4" /> ฉบับส่ง (PDF)
                                <ExternalLink className="h-3 w-3" />
                              </a>
                              <CopyIconButton url={t.notebook_submit_url} label="ลิงก์ PDF" />
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-gray-400">
                              <FileCheck2 className="h-4 w-4" /> ยังไม่ส่ง PDF
                            </span>
                          )}
                          </span>
                          {/* Virtual Skills Key (vr.vex.com) — เห็นจากลิสต์เลยว่าทีมไหน
                              ยังไม่ได้กรอก และคัดลอกคีย์ไปใช้ได้จากตรงนี้ */}
                          <span className="inline-flex items-center gap-1 min-w-0">
                          {t.vr_skills_key ? (
                            <span className="inline-flex items-center gap-1 text-purple-700 min-w-0">
                              <Gamepad2 className="h-4 w-4 shrink-0" />
                              <span className="font-mono font-semibold tracking-wider truncate">
                                {t.vr_skills_key}
                              </span>
                              <CopyIconButton url={t.vr_skills_key} label="VR key" />
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-gray-400">
                              <Gamepad2 className="h-4 w-4" /> ยังไม่มี VR key
                            </span>
                          )}
                          </span>
                        </div>
                      </div>
                      <div className={cn('flex items-center gap-2 shrink-0 flex-wrap justify-end', !canManage && 'hidden')}>
                        {/* One link per team — both views share it (bottom tab bar
                            switches; either token resolves the team server-side). */}
                        {(t.practiceLink || t.eventLink) && (
                          <CopyLinkButton
                            label="ลิงก์ทีม"
                            url={t.practiceLink ? publicUrl('p', t.practiceLink) : publicUrl('e', t.eventLink)}
                          />
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-gray-500 hover:text-primary"
                          onClick={() => setEditTeam(t)}
                          aria-label="แก้ไขทีม"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-gray-500 hover:text-red-600"
                          onClick={() => setDeleteTeam(t)}
                          aria-label="ลบทีม"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Students (removable) + add button. Each chip shows LINE
                        status so admins can tell the parent to connect LINE. */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {t.kids.map((k) => (
                        <Tooltip
                          key={k.id}
                          label={k.hasLine ? 'ผู้ปกครองเชื่อม LINE แล้ว (รับแจ้งเตือนได้)' : 'ยังไม่เชื่อม LINE — แจ้งผู้ปกครองให้เชื่อมเพื่อรับการแจ้งเตือน'}
                        >
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold',
                              k.hasLine ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'
                            )}
                          >
                            <MessageCircle
                              className={cn('h-4 w-4', k.hasLine ? 'text-green-500' : 'text-amber-400')}
                            />
                            <span className="vex-kid-name">{k.nickname}</span>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => setRemoveKid({ team: t, kid: k })}
                                className="opacity-60 hover:text-red-600 hover:opacity-100"
                                aria-label={`ลบ ${k.nickname}`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </span>
                        </Tooltip>
                      ))}
                      {canManage && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 text-primary border-primary/40 hover:bg-primary/5"
                          onClick={() => setAddToTeam(t)}
                        >
                          <UserPlus className="h-3.5 w-3.5" /> เพิ่มสมาชิก
                        </Button>
                      )}
                    </div>
                    {t.kids.some((k) => !k.hasLine) && (
                      <p className="text-[11px] text-amber-600">
                        <MessageCircle className="h-3 w-3 inline mr-0.5" />
                        มีนักเรียนที่ผู้ปกครองยังไม่เชื่อม LINE — แจ้งให้เชื่อมเพื่อรับการแจ้งเตือน
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {/* Edit team */}
      {editTeam && (
        <EditTeamForm
          team={editTeam}
          open={!!editTeam}
          onOpenChange={(o) => !o && setEditTeam(null)}
          onSaved={loadTeams}
        />
      )}

      {/* Add students */}
      {addToTeam && (
        <AddStudentsDialog
          teamId={addToTeam.id}
          open={!!addToTeam}
          onOpenChange={(o) => !o && setAddToTeam(null)}
          onAdded={loadTeams}
        />
      )}

      {/* Delete team confirm */}
      <AlertDialog open={!!deleteTeam} onOpenChange={(o) => !o && setDeleteTeam(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ลบทีม {deleteTeam?.team_number}?</AlertDialogTitle>
            <AlertDialogDescription>
              จะลบเด็ก, การแจ้งเข้าร่วม และการซ้อมของทีมนี้ทั้งหมด ไม่สามารถกู้คืนได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                doDeleteTeam()
              }}
              disabled={busy}
              className="bg-red-600 hover:bg-red-700"
            >
              {busy ? 'กำลังลบ...' : 'ลบทีม'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Remove kid confirm */}
      <AlertDialog open={!!removeKid} onOpenChange={(o) => !o && setRemoveKid(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ลบ {removeKid?.kid.nickname} ออกจากทีม?</AlertDialogTitle>
            <AlertDialogDescription>
              การแจ้งเข้าร่วมและการซ้อมของนักเรียนคนนี้ในทีมนี้จะถูกลบด้วย
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                doRemoveKid()
              }}
              disabled={busy}
              className="bg-red-600 hover:bg-red-700"
            >
              {busy ? 'กำลังลบ...' : 'ลบออกจากทีม'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
