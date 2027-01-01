'use client'

// หน้าหลักของแอปผู้ปกครอง — คาบถัดไป · สิ่งที่ต้องทำ · ทีม VEX · คอร์สที่เรียนอยู่ · ผลงานล่าสุด
// /api/liff/home decides who the family is; courses and team data load beside it and never block the page.

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarSync, GraduationCap, MessageCircle, Trophy, UserPlus, WalletMinimal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StudentBadge, StudentChips } from '@/components/ui/student-badge'
import { useLiff } from '@/components/liff/liff-provider'
import { CourseCard } from '@/components/liff/course-card'
import { DateBlock, LiffMore, LiffRow, LiffSection, ManBand, manSrc, type ManPose } from '@/components/liff/parts'
import { PaySheet } from '@/components/liff/pay-sheet'
import { RenewSheet } from '@/components/liff/renew-sheet'
import { LiffLanguageButton } from '@/components/liff/language'
import { ProfileButton } from '@/components/liff/profile-button'
import { TeamNext } from '@/components/liff/team-next'
import { useFamilyCourses } from '@/hooks/useFamilyCourses'
import { useHasTeam } from '@/hooks/useHasTeam'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { useTeamData } from '@/hooks/useTeamData'
import { liffFetch } from '@/lib/line/liff-fetch'
import { getLiffCache, setLiffCache } from '@/lib/line/liff-cache'
import { kidName } from '@/lib/line/kid-name'
import { bangkokToday, daysAwayLabel, formatNumber, thaiDateLabel, thaiWeekdayDateLabel } from '@/lib/format'
import { upcomingEvents } from '@/lib/vex/team-view'
import type { FamilyCourse } from '@/lib/supabase/services/liff-courses'
import { Loading } from '@/components/ui/loading'
import { Skeleton } from '@/components/ui/skeleton'
import { said, tr } from '@/lib/i18n/parent'
import { toast } from 'sonner'

interface NextClass {
  className: string; subjectName: string; subjectColor?: string | null
  sessionNumber: number
  totalSessions?: number
  sessionDate: string; startTime: string; endTime: string
  branchName: string; studentName: string
}

interface HomeSummary {
  hasParent: boolean
  parentName: string
  pendingMakeupCount: number
  // One upcoming class per student; nextClass kept for cached old payloads.
  nextClasses?: NextClass[]
  nextClass: NextClass | null
}

function Hero({ title, text, pose = 'hello', children }: { title: React.ReactNode; text?: React.ReactNode; pose?: ManPose; children?: React.ReactNode }) {
  return (
    <header className="liff-hero">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={manSrc(pose)} alt="" className="liff-hero-man" />
      <div className="liff-hero-top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-white.svg" alt="CodeLab" className="liff-hero-logo brand-white" />
        <LiffLanguageButton className="liff-header-btn ml-auto" />
        <ProfileButton />
      </div>
      <h1 className="liff-hero-title">{title}</h1>
      <div className="liff-hero-text">{text}</div>
      {children && <div className="liff-hero-extra">{children}</div>}
    </header>
  )
}

function Dashboard() {
  const router = useRouter()
  const { liff, profile, isLoading: liffLoading } = useLiff()
  const cacheKey = profile?.userId ? `home:${profile.userId}` : null
  const cached = cacheKey ? getLiffCache<HomeSummary>(cacheKey) : undefined
  const [loading, setLoading] = useState(!cached)
  const [data, setData] = useState<HomeSummary | null>(cached ?? null)
  const [kid, setKid] = useState('') // '' = every kid
  const [renew, setRenew] = useState<FamilyCourse | null>(null)
  const [pay, setPay] = useState<FamilyCourse | null>(null)

  // token คำเชิญ "ผู้รับการแจ้งเตือนเพิ่มเติม" จากลิงก์เชิญ — อ่านครั้งเดียวตอน mount
  // (บางเคส LIFF ห่อ query ไว้ใน liff.state)
  const [inviteToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    const params = new URLSearchParams(window.location.search)
    let token = params.get('recipientInvite')
    if (!token) {
      const state = params.get('liff.state')
      if (state) token = new URLSearchParams(state.replace(/^\?/, '')).get('recipientInvite')
    }
    return token
  })
  // มีคำเชิญ → ต้องตอบรับให้เสร็จก่อนค่อยโหลดข้อมูล ไม่งั้นหน้าจะโหลดแข่งกันแล้ว
  // แว้บเป็น "ยังไม่ได้ลงทะเบียน" ทั้งที่ตอบรับสำเร็จ (ต้อง refresh ถึงเห็นข้อมูลลูก)
  const [invitePending, setInvitePending] = useState<boolean>(() => !!inviteToken)

  // ตอบรับคำเชิญ — ผู้กดลิงก์คือผู้รับใหม่ ทำงานได้แม้ยังไม่ลงทะเบียนเป็นผู้ปกครองเอง
  useEffect(() => {
    if (!inviteToken || liffLoading || !profile?.userId) return
    ;(async () => {
      try {
        const res = await liffFetch('/api/liff/recipients', {
          lineUserId: profile.userId,
          action: 'accept',
          token: inviteToken,
          displayName: profile.displayName,
          pictureUrl: (profile as any).pictureUrl,
        })
        // กดลิงก์เดิมซ้ำ (ตอบรับไปแล้ว) = ผปค.ใช้ลิงก์เป็นทางเข้าแอป — พาเข้าหน้า
        // ข้อมูลลูกเงียบ ๆ ไม่ต้องเด้งข้อความเหมือนทำอะไรผิด
        if (!res?.alreadyAccepted) {
          toast.success(
            tr('🎉 ตอบรับสำเร็จ! ดูตารางเรียน แจ้งลา และดูผลการเรียนของบุตรหลานได้เลย'),
            { duration: 6000 }
          )
          // ยังไม่มีข้อมูลติดต่อของผู้รับคนนี้ → พาไปกรอกที่หน้าโปรไฟล์
          // (ฟอร์มเปิดรออยู่แล้วเมื่อยังไม่มีเบอร์) ทางโรงเรียนจะได้ติดต่อกลับได้
          setTimeout(() => router.push('/liff/profile'), 1200)
        }
      } catch (e: any) {
        toast.error(said(e?.message) || tr('ตอบรับคำเชิญไม่สำเร็จ'), { duration: 6000 })
      } finally {
        const url = new URL(window.location.href)
        url.searchParams.delete('recipientInvite')
        window.history.replaceState({}, '', url.toString())
        setInvitePending(false) // ปลดล็อกให้ effect โหลดข้อมูลทำงาน (เห็นข้อมูลลูกทันที ไม่ต้อง refresh)
      }
    })()
    // ยิงครั้งเดียวต่อ token — profile.userId นิ่งแล้วตอน liffLoading จบ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteToken, liffLoading, profile?.userId])

  const load = useCallback(async () => {
    if (!profile?.userId) return
    try {
      const res = await liffFetch<HomeSummary & { success: boolean }>('/api/liff/home', { lineUserId: profile.userId })
      setData(res)
      setLiffCache(`home:${profile.userId}`, res)
    } catch (e) {
      console.error('[dashboard] load error', e)
    } finally {
      setLoading(false)
    }
  }, [profile?.userId])

  useEffect(() => {
    if (!liffLoading && !invitePending) load()
  }, [liffLoading, invitePending, load])
  usePageRefresh(load)

  const ready = !invitePending && !!data?.hasParent
  const hasTeam = useHasTeam()
  const { data: family } = useFamilyCourses(ready)
  const { data: team } = useTeamData(ready && hasTeam)

  // ยังไม่ได้เพิ่มเพื่อน OA → LINE push ไม่ถึง — ชวนเพิ่มเพื่อน (โดยเฉพาะ account รอง
  // ที่เข้ามาจากลิงก์เชิญ ยังไม่เคยแอด OA และไม่มี rich menu เป็นทางเข้า)
  const [addFriendUrl, setAddFriendUrl] = useState<string | null>(null)
  useEffect(() => {
    if (liffLoading || invitePending || !data?.hasParent || !liff) return
    let active = true
    ;(async () => {
      try {
        const friendship = await (liff as any).getFriendship?.()
        if (!friendship || friendship.friendFlag) return
        const res = await fetch('/api/liff/oa-info')
        const info = await res.json().catch(() => null)
        if (active && info?.success && info.addFriendUrl) setAddFriendUrl(info.addFriendUrl)
      } catch {
        // getFriendship ใช้ได้เฉพาะเมื่อ channel ผูกกับ OA — ถ้าไม่ได้ก็ข้าม ไม่ต้องเด้งอะไร
      }
    })()
    return () => { active = false }
  }, [liffLoading, invitePending, data?.hasParent, liff])

  // ตอบรับคำเชิญยังไม่เสร็จ = ยังบอกไม่ได้ว่าเป็นบ้านไหน → คงจอโหลดเต็มไว้
  if (invitePending) return <Loading fullScreen size="lg" />

  // เปิดแอป/สลับแท็บมาแล้วยังไม่มีข้อมูล → วาดโครงหน้าหลักไว้ก่อน
  if (liffLoading || loading) {
    return (
      <>
        <Hero title={tr('สวัสดีค่ะ')} />
        <div className="liff-body liff-hero-overlap">
          <div className="soft-card space-y-3 py-4"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>
          <Skeleton className="h-7 w-32" />
          <div className="soft-card space-y-3 py-4"><Skeleton className="h-6 w-40" /><Skeleton className="h-3 w-full" /><Skeleton className="h-5 w-48" /></div>
        </div>
      </>
    )
  }

  // the family could not be loaded at all (offline …): say so, never "not registered"
  if (!data) {
    return (
      <>
        <Hero title={tr('สวัสดีค่ะ')} />
        <div className="liff-body liff-hero-overlap">
          <div className="soft-card space-y-3 py-6 text-center">
            <p>{tr('โหลดข้อมูลไม่สำเร็จ')}</p>
            <Button onClick={() => { setLoading(true); load() }}>{tr('ลองใหม่')}</Button>
          </div>
        </div>
      </>
    )
  }

  // Logged in but not registered yet
  if (data.hasParent === false) {
    return (
      <>
        <Hero title={tr('ยินดีต้อนรับสู่ CodeLab')} text={tr('ลงทะเบียนก่อนเริ่มใช้งาน')} />
        <div className="liff-body liff-hero-overlap">
          <div className="soft-card space-y-3 py-4">
            <p>{tr('ดูตารางเรียน แจ้งลา และดูผลงานของลูกได้ในแอปนี้')}</p>
            <Button size="lg" className="w-full" onClick={() => router.push('/liff/register')}><UserPlus />{tr('ลงทะเบียนใหม่')}</Button>
            <Button size="lg" variant="secondary" className="w-full" onClick={() => router.push('/liff/profile')}>{tr('เคยลงทะเบียนที่สาขาแล้ว')}</Button>
          </div>
        </div>
      </>
    )
  }

  const today = bangkokToday()
  const name = (profile?.displayName || data.parentName || tr('ผู้ปกครอง')).trim()
  const nextClasses = data.nextClasses?.length ? data.nextClasses : data.nextClass ? [data.nextClass] : []
  const courses = family?.courses ?? []
  // home lessons carry the kid's name only, so the filter goes by name
  const kids = Array.from(new Set([...courses.map((c) => c.studentName), ...nextClasses.map((n) => n.studentName)])).filter(Boolean)
  const mine = <T extends { studentName: string }>(list: T[]) => (kid ? list.filter((x) => x.studentName === kid) : list)

  const lessons = mine(nextClasses)
  const live = mine(courses.filter((c) => !c.finished))
  // a kid with no running course: show the one that just ended
  const ended = mine(courses.filter((c) => c.finished))
    .filter((c, i, all) => all.findIndex((x) => x.studentId === c.studentId) === i && !courses.some((x) => x.studentId === c.studentId && !x.finished))
  const works = mine(family?.works ?? [])
  const members = (hasTeam ? team?.members ?? [] : []).filter((m) => !kid || courses.some((c) => c.studentName === kid && c.studentId === m.studentId) || m.nickname === kid)
  const unanswered = members.map((m) => ({ m, n: upcomingEvents(m, today).filter((e) => e.rsvp === 'pend').length })).filter((x) => x.n > 0)
  const endingSoon = live.filter((c) => c.ending && !c.renewedTo)
  const owing = live.filter((c) => c.unpaid > 0)
  const hasTodo = endingSoon.length + owing.length + unanswered.length + data.pendingMakeupCount > 0
  const first = lessons[0]

  return (
    <>
      <Hero
        title={<>{tr('สวัสดีค่ะ')}<br />{name}</>}
        text={first ? tr('คาบถัดไป {0}', daysAwayLabel(first.sessionDate.slice(0, 10), today)) : tr('ยังไม่มีคาบเรียนถัดไป')}
        pose={family && !live.length && ended.length ? 'cheer' : 'hello'}
      >
        {kids.length > 1 && (
          <StudentChips onBrand options={kids.map((k) => ({ id: k, name: k }))} value={kid} onChange={setKid} allLabel={tr('ทุกคน')} className="relative mt-3" />
        )}
      </Hero>

      <div className="liff-body liff-hero-overlap">
        <div className="soft-card">
          {lessons.map((n, i) => (
            <button key={`${n.studentName}-${i}`} type="button" onClick={() => router.push('/liff/schedule')} className="soft-row press-flat">
              <DateBlock date={n.sessionDate} top="month" />
              <span className="ml-1 min-w-0 flex-1">
                <span className="flex items-start gap-2">
                  <span className="min-w-0 flex-1 text-lg font-bold leading-snug">{n.subjectName}</span>
                  <StudentBadge name={n.studentName} size="md" />
                </span>
                <span className="block text-muted-foreground">{tr('{0} {1}-{2} น.', thaiWeekdayDateLabel(n.sessionDate), n.startTime?.slice(0, 5), n.endTime?.slice(0, 5))}</span>
                <span className="block text-muted-foreground">{tr('{0}{1}ครั้งที่ {2}{3}', n.branchName, (n.branchName && ' · ') || '', n.sessionNumber, n.totalSessions ? `/${n.totalSessions}` : '')}</span>
              </span>
            </button>
          ))}
          {!lessons.length && <p className="soft-card-note">{tr('ไม่มีคาบเรียนที่กำลังจะถึง')}</p>}
        </div>

        {/* ยังไม่ได้เพิ่มเพื่อน OA → แจ้งเตือนทาง LINE จะส่งไม่ถึง */}
        {addFriendUrl && (
          <div className="soft-card">
            <LiffRow
              icon={MessageCircle} tone="green" title={tr('เพิ่มเพื่อน CodeLab ใน LINE')} text={tr('ไม่อย่างนั้นแจ้งเตือนจะส่งไม่ถึง')}
              onClick={() => { if (liff?.openWindow) liff.openWindow({ url: addFriendUrl, external: true }); else window.open(addFriendUrl, '_blank') }}
            />
          </div>
        )}

        {hasTodo && (
          <LiffSection title={tr('สิ่งที่ต้องทำ')}>
            <div className="soft-card">
              {endingSoon.map((c) => (
                <LiffRow key={c.enrollmentId} icon={GraduationCap} tone="blue" title={tr('คอร์ส{0}ใกล้จบ', kidName(c.studentName))} text={tr('{0} เหลือ {1} ครั้ง คุยต่อคอร์สได้เลย', c.subjectName, c.remaining)} onClick={() => setRenew(c)} />
              ))}
              {owing.map((c) => (
                <LiffRow key={c.enrollmentId} icon={WalletMinimal} tone="red" title={tr('ค่าเรียนค้าง {0} บาท', formatNumber(c.unpaid))} text={`${c.subjectName} · ${kidName(c.studentName)}`} onClick={() => setPay(c)} />
              ))}
              {unanswered.map(({ m, n }) => (
                <LiffRow key={m.kidId} icon={Trophy} tone="yellow" title={tr('ตอบรับการแข่ง {0} รายการ', n)} text={tr('{0} · ทีม {1}', kidName(m.nickname), m.team.teamNumber)} onClick={() => router.push('/liff/team?tab=events')} />
              ))}
              {data.pendingMakeupCount > 0 && (
                <LiffRow icon={CalendarSync} tone="violet" title={tr('นัดเรียนชดเชย {0} ครั้ง', data.pendingMakeupCount)} text={tr('เลือกวันที่สะดวกแล้วส่งให้แอดมิน')} onClick={() => router.push('/liff/makeup')} />
              )}
            </div>
          </LiffSection>
        )}

        {members.map((m) => (
          <LiffSection key={m.kidId} title={tr('ทีมแข่ง VEX {0}', m.team.teamNumber)} action={members.length > 1 ? <StudentBadge name={m.nickname} size="md" /> : undefined}>
            <TeamNext member={m} onMatch={() => router.push('/liff/team?tab=events')} onPractice={() => router.push('/liff/team?tab=practice')} />
          </LiffSection>
        ))}

        {live.length > 0 && (
          <LiffSection title={tr('คอร์สที่เรียนอยู่')}>
            {live.map((c) => <CourseCard key={c.enrollmentId} course={c} onOpen={() => router.push(`/liff/course/${c.enrollmentId}`)} onRenew={() => setRenew(c)} />)}
          </LiffSection>
        )}

        {ended.map((c) => (
          <div key={c.enrollmentId} className="space-y-2">
            <ManBand pose="cheer" small={tr('{0}เรียนจบแล้ว', kidName(c.studentName))} big={c.subjectName}><p>{tr('จบ {0}', thaiDateLabel(c.endDate))}</p></ManBand>
            <div className="flex gap-2">
              <Button size="lg" className="flex-1" onClick={() => setRenew(c)}>{tr('คุยคอร์สถัดไป')}</Button>
              <Button size="lg" variant="secondary" className="flex-1 bg-card" onClick={() => router.push(`/liff/course/${c.enrollmentId}`)}>{tr('ดูคอร์สนี้')}</Button>
            </div>
          </div>
        ))}

        {works.length > 0 && (
          <LiffSection title={tr('ผลงานล่าสุด')} action={<LiffMore onClick={() => router.push('/liff/feedback')}>{tr('ดูทั้งหมด')}</LiffMore>}>
            {works.map((w) => (
              <button key={w.studentId} type="button" onClick={() => router.push('/liff/feedback')} className="soft-card press-flat flex w-full overflow-hidden px-0 text-left">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {w.photo && <img src={w.photo} alt="" className="work-thumb" loading="lazy" />}
                <span className="min-w-0 flex-1 px-3.5 py-3">
                  <span className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 font-semibold">{w.subjectName}</span>
                    {!kid && <StudentBadge name={w.studentName} />}
                  </span>
                  {w.feedback && <span className="line-clamp-2 text-muted-foreground">{w.feedback}</span>}
                  <span className="block text-muted-foreground">{tr('ครั้งที่ {0} · {1}', w.number, thaiDateLabel(w.date))}</span>
                </span>
              </button>
            ))}
          </LiffSection>
        )}
      </div>

      <RenewSheet course={renew} onClose={() => setRenew(null)} />
      <PaySheet course={pay} branches={family?.branches ?? []} onClose={() => setPay(null)} />
    </>
  )
}

export default function LiffHomePage() {
  return <Dashboard />
}
