'use client'

// "ผลงาน" — what the teacher wrote and photographed in each lesson (URL stays /liff/feedback: LINE messages link here)

import { useCallback, useEffect, useState } from 'react'
import { Share2 } from 'lucide-react'
import { FormSelect } from '@/components/ui/form-select'
import { Lightbox } from '@/components/ui/lightbox'
import { Skeleton } from '@/components/ui/skeleton'
import { StudentBadge, StudentChips } from '@/components/ui/student-badge'
import { TeacherBadge } from '@/components/ui/teacher-badge'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffPageHeader } from '@/components/liff/page-header'
import { ProfileButton } from '@/components/liff/profile-button'
import { LiffMore } from '@/components/liff/parts'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { liffFetch } from '@/lib/line/liff-fetch'
import { getLiffCache, setLiffCache } from '@/lib/line/liff-cache'
import { kidName } from '@/lib/line/kid-name'
import { shareToLine } from '@/lib/line/share'
import { thaiDateLabel } from '@/lib/format'
import { tr } from '@/lib/i18n/parent'
import { toast } from 'sonner'

interface Work {
  id: string
  studentId: string
  studentName: string
  subjectName: string
  sessionNumber: number
  sessionDate: string
  feedback: string
  photos: string[]
  teacherName: string
  teacherImage?: string | null
}
interface WorkData { students: any[]; feedbacks: Work[] }

const PAGE = 10

export default function WorkPage() {
  const { liff, profile, isLoading } = useLiff()
  const userId = profile?.userId
  const cacheKey = userId ? `feedback:${userId}` : null
  const [data, setData] = useState<WorkData | null>(() => (cacheKey ? getLiffCache<WorkData>(cacheKey) ?? null : null))
  const [failed, setFailed] = useState(false)
  const [studentId, setStudentId] = useState('')
  const [subject, setSubject] = useState('all')
  const [limit, setLimit] = useState(PAGE)
  const [zoom, setZoom] = useState<{ images: string[]; index: number } | null>(null)

  const load = useCallback(async () => {
    if (!userId || !cacheKey) return
    try {
      const json = await liffFetch('/api/liff/feedback', { lineUserId: userId })
      const next = { students: json.students || [], feedbacks: json.feedbacks || [] }
      setData(next)
      setLiffCache(cacheKey, next)
      setFailed(false)
    } catch (error) {
      console.error('Error loading feedback:', error)
      setFailed(true)
      toast.error(tr('โหลดผลงานไม่สำเร็จ'))
    }
  }, [userId, cacheKey])

  useEffect(() => {
    if (isLoading || !cacheKey) return
    const cached = getLiffCache<WorkData>(cacheKey)
    if (cached) setData(cached)
    load()
  }, [isLoading, cacheKey, load])
  usePageRefresh(load)

  const students = data?.students ?? []
  // Scope to the chosen kid first, so the course list shows that kid's courses only
  const ofKid = (data?.feedbacks ?? []).filter((f) => !studentId || f.studentId === studentId)
  const subjects = Array.from(new Set(ofKid.map((f) => f.subjectName).filter(Boolean)))
  const works = ofKid.filter((f) => subject === 'all' || f.subjectName === subject)

  const share = (w: Work) => shareToLine(liff, {
    text: [tr('ผลงานของ{0} · {1}', kidName(w.studentName), w.subjectName), w.feedback, 'CodeLab'].filter(Boolean).join('\n'),
    images: w.photos,
    sent: tr('แชร์ผลงานแล้ว'),
  })

  return (
    <>
      <LiffPageHeader title={tr('ผลงาน')} action={<ProfileButton />} />
      <div className="liff-body">
        {!data ? (
          failed
            ? <p className="soft-card soft-card-note">{tr('โหลดข้อมูลไม่สำเร็จ ลองดึงหน้าลงเพื่อโหลดใหม่')}</p>
            : [0, 1].map((i) => <div key={i} className="soft-card space-y-3 py-4"><Skeleton className="h-48 w-full" /><Skeleton className="h-6 w-40" /><Skeleton className="h-12 w-full" /></div>)
        ) : (
          <>
            {students.length > 1 && (
              <StudentChips
                options={students.map((s: any) => ({ id: s.id, name: s.nickname || s.name }))}
                value={studentId}
                // the new kid's courses differ: a stale course would show an empty list
                onChange={(id) => { setStudentId(id); setSubject('all'); setLimit(PAGE) }}
                allLabel={tr('ทุกคน')}
              />
            )}
            {subjects.length > 1 && (
              <FormSelect
                value={subject}
                onValueChange={(v) => { setSubject(v); setLimit(PAGE) }}
                options={[{ value: 'all', label: tr('ทุกคอร์ส') }, ...subjects.map((s) => ({ value: s, label: s }))]}
              />
            )}

            {!works.length && <p className="soft-card soft-card-note">{tr('ครูจะส่งผลงานมาให้ดูที่นี่หลังเรียน')}</p>}

            {works.slice(0, limit).map((w) => (
              <article key={w.id} className="soft-card overflow-hidden px-0">
                {w.photos?.length > 0 && (
                  <div className={w.photos.length > 1 ? 'grid grid-cols-2 gap-0.5' : undefined}>
                    {w.photos.map((url, i) => (
                      <button key={url} type="button" onClick={() => setZoom({ images: w.photos, index: i })} className="press-flat block w-full" aria-label={tr('ดูรูปใหญ่')}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={tr('ผลงานของ{0}', kidName(w.studentName))} loading="lazy" className="work-photo" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="space-y-2 px-3.5 py-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-lg font-bold leading-snug">{w.subjectName}</h2>
                      <p className="text-muted-foreground">{tr('ครั้งที่ {0} · {1}', w.sessionNumber, thaiDateLabel(w.sessionDate))}</p>
                    </div>
                    <StudentBadge name={w.studentName} size="md" />
                  </div>
                  {w.feedback && <p className="whitespace-pre-wrap">{w.feedback}</p>}
                  <div className="flex items-center justify-between gap-2">
                    <TeacherBadge name={w.teacherName} imageUrl={w.teacherImage} size="md" />
                    <LiffMore onClick={() => share(w)}><Share2 className="size-5" />{tr('แชร์')}</LiffMore>
                  </div>
                </div>
              </article>
            ))}
            {works.length > limit && (
              <LiffMoreButton onClick={() => setLimit(limit + PAGE)} left={works.length - limit} />
            )}
          </>
        )}
      </div>
      {zoom && <Lightbox images={zoom.images} index={zoom.index} onIndexChange={(index) => setZoom({ ...zoom, index })} onClose={() => setZoom(null)} />}
    </>
  )
}

function LiffMoreButton({ onClick, left }: { onClick: () => void; left: number }) {
  return <div className="text-center"><LiffMore onClick={onClick}>{tr('ดูอีก {0} รายการ', left)}</LiffMore></div>
}
