'use client'

// "ครอบครัว" — ลูก · ผู้ปกครอง · ผู้รับแจ้งเตือนทาง LINE · ติดต่อโรงเรียน (URL stays /liff/profile)

import { Fragment, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, LogOut, MapPin, MessageCircle, Pencil, Phone, Plus, Share2, Trash2, UserPlus } from 'lucide-react'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loading } from '@/components/ui/loading'
import { Pill } from '@/components/ui/pill'
import { Skeleton } from '@/components/ui/skeleton'
import { StudentBadge } from '@/components/ui/student-badge'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffPageHeader } from '@/components/liff/page-header'
import { LiffMore, LiffRow, LiffSection, LineButton, ManBand } from '@/components/liff/parts'
import { useFamilyCourses } from '@/hooks/useFamilyCourses'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { allergyText } from '@/lib/allergy'
import { liffFetch } from '@/lib/line/liff-fetch'
import { openOaChat } from '@/lib/line/oa-chat'
import { openOutside } from '@/lib/line/open-outside'
import { shareToLine } from '@/lib/line/share'
import type { Parent, Student } from '@/types/models'
import { gradeShown } from '@/lib/constants/grade-levels'
import { forStaff, said, tr } from '@/lib/i18n/parent'
import { toast } from 'sonner'

function ProfileContent() {
  const router = useRouter()
  const confirm = useConfirm()
  const { liff, profile, isLoggedIn, isLoading: liffLoading } = useLiff()
  const [parentData, setParentData] = useState<Parent | null>(null)
  const [students, setStudents] = useState<Student[]>([])
  const [isLoadingData, setIsLoadingData] = useState(true)
  const [parentId, setParentId] = useState<string | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [hasParent, setHasParent] = useState<boolean | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const { data: family } = useFamilyCourses(hasParent === true)
  usePageRefresh(async () => { if (profile?.userId && !editingSelf) await loadParentData(profile.userId) })
  // account รอง (ผู้รับแจ้งเตือนที่ถูกเชิญ) — ใช้ portal ได้เหมือนผู้ปกครองหลัก
  // (ดูตาราง/แจ้งลา/ดู feedback) แต่ข้อมูลครอบครัวยังยึดของผู้ปกครองหลัก
  const [isSecondary, setIsSecondary] = useState(false)
  // ข้อมูลติดต่อของตัวผู้รับเอง — เขาแก้ของตัวเองได้
  const [viewerRecipient, setViewerRecipient] = useState<{
    id: string
    label: string | null
    fullName: string | null
    phone: string | null
    email: string | null
    displayName: string | null
    needsContactInfo: boolean
  } | null>(null)
  const [editingSelf, setEditingSelf] = useState(false)
  const [savingSelf, setSavingSelf] = useState(false)
  const [selfForm, setSelfForm] = useState({ fullName: '', phone: '', email: '', label: '' })
  
  // Delete confirmation state
  const [deleteStudentData, setDeleteStudentData] = useState<Student | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [navigating, setNavigating] = useState(false)

  // ผู้รับแจ้งเตือน LINE เพิ่มเติม (พ่อ/แม่คนที่ 2)
  interface LineRecipient { id: string; label: string | null; displayName: string | null; pictureUrl: string | null; accepted: boolean; inviteUrl: string | null }
  const [recipients, setRecipients] = useState<LineRecipient[]>([])
  const [showInviteForm, setShowInviteForm] = useState(false)
  const [inviteLabel, setInviteLabel] = useState('')
  const [creatingInvite, setCreatingInvite] = useState(false)
  const [removingRecipientId, setRemovingRecipientId] = useState<string | null>(null)

  // ผู้รับเพิ่มเติมบันทึกข้อมูลติดต่อของตัวเอง (ชื่อจริง/เบอร์/อีเมล/ความสัมพันธ์)
  const saveSelfInfo = async () => {
    if (!profile?.userId) return
    if (!selfForm.phone.trim()) {
      toast.error(tr('กรุณากรอกเบอร์โทรศัพท์'))
      return
    }
    setSavingSelf(true)
    try {
      const res = await liffFetch('/api/liff/profile-update', {
        lineUserId: profile.userId,
        scope: 'recipient',
        data: selfForm,
      })
      if (!res?.success) throw new Error(said(res?.error) || tr('บันทึกไม่สำเร็จ'))
      toast.success(tr('บันทึกข้อมูลของคุณแล้ว'))
      setEditingSelf(false)
      setViewerRecipient((prev) =>
        prev
          ? {
              ...prev,
              fullName: selfForm.fullName || null,
              phone: selfForm.phone || null,
              email: selfForm.email || null,
              label: selfForm.label || null,
              needsContactInfo: !selfForm.phone,
            }
          : prev
      )
    } catch (e: any) {
      toast.error(said(e?.message) || tr('เกิดข้อผิดพลาด'))
    } finally {
      setSavingSelf(false)
    }
  }

  const loadRecipients = async (lineUserId: string) => {
    try {
      const data = await liffFetch('/api/liff/recipients', { lineUserId, action: 'list' })
      if (data?.success) setRecipients(data.recipients || [])
    } catch (error) {
      console.error('Error loading recipients:', error)
    }
  }

  // แชร์ลิงก์เชิญ: ใช้ทั้งตอนสร้างใหม่ และกดแชร์ซ้ำจากแถวที่รอตอบรับ
  const shareInviteUrl = async (inviteUrl: string) => {
    const inviteText = [
      `👨‍👩‍👧 ${tr('คำเชิญรับการแจ้งเตือนจาก CodeLab School')}`,
      tr('{0} เชิญคุณรับแจ้งเตือนตารางเรียน/ข่าวสารของบุตรหลานทาง LINE', parentData?.displayName || tr('ผู้ปกครอง')),
      `\n${tr('กดลิงก์นี้เพื่อตอบรับ (ภายใน 3 วัน):')}\n${inviteUrl}`,
    ].join('\n')

    await shareToLine(liff, { text: inviteText, sent: tr('ส่งคำเชิญแล้ว รอผู้รับกดตอบรับ') })
  }

  const createInvite = async () => {
    if (!profile?.userId) return
    setCreatingInvite(true)
    try {
      const data = await liffFetch('/api/liff/recipients', {
        lineUserId: profile.userId,
        action: 'invite',
        label: inviteLabel.trim(),
      })
      if (!data?.success || !data.inviteUrl) throw new Error(said(data?.error) || tr('สร้างลิงก์ไม่สำเร็จ'))

      await shareInviteUrl(data.inviteUrl)
      setShowInviteForm(false)
      setInviteLabel('')
      loadRecipients(profile.userId)
    } catch (error: any) {
      toast.error(said(error?.message) || tr('สร้างคำเชิญไม่สำเร็จ'))
    } finally {
      setCreatingInvite(false)
    }
  }

  const removeRecipient = async (id: string) => {
    if (!profile?.userId) return
    setRemovingRecipientId(id)
    try {
      const data = await liffFetch('/api/liff/recipients', { lineUserId: profile.userId, action: 'remove', id })
      if (!data?.success) throw new Error(said(data?.error) || tr('ลบไม่สำเร็จ'))
      setRecipients((prev) => prev.filter((r) => r.id !== id))
      toast.success(tr('ลบผู้รับการแจ้งเตือนแล้ว'))
    } catch (error: any) {
      toast.error(said(error?.message) || tr('ลบไม่สำเร็จ'))
    } finally {
      setRemovingRecipientId(null)
    }
  }

  // Check authentication
  useEffect(() => {
    if (!liffLoading) {
      if (!isLoggedIn && liff) {
        console.log('[ProfileContent] Not logged in, redirecting...')
        liff.login({ redirectUri: window.location.href })
      } else if (isLoggedIn) {
        setAuthChecked(true)
      }
    }
  }, [liffLoading, isLoggedIn, liff])

  useEffect(() => {
    if (profile?.userId && authChecked) {
      loadParentData(profile.userId)
    }
  }, [profile, authChecked])

  const loadParentData = async (lineUserId: string) => {
    try {

      // Single round-trip via server route (service role + verified token / RPC)
      const data = await liffFetch('/api/liff/profile', { lineUserId })

      setLoadFailed(false)
      if (data?.hasParent && data.parent) {
        setParentData(data.parent as Parent)
        setParentId(data.parent.id)
        setHasParent(true)
        setStudents((data.students || []) as Student[])
        setIsSecondary(!!data.viewerIsSecondary)
        setViewerRecipient(data.viewerRecipient || null)
        if (data.viewerRecipient) {
          setSelfForm({
            fullName: data.viewerRecipient.fullName || '',
            phone: data.viewerRecipient.phone || '',
            email: data.viewerRecipient.email || '',
            label: data.viewerRecipient.label || '',
          })
          // ยังไม่เคยกรอกเบอร์ → เปิดฟอร์มให้เลย ไม่ต้องให้หาเอง
          if (data.viewerRecipient.needsContactInfo) setEditingSelf(true)
        }
        // จัดการผู้รับแจ้งเตือนได้เฉพาะ account หลัก (API ก็กันไว้อีกชั้น)
        if (!data.viewerIsSecondary) loadRecipients(lineUserId)
      } else {
        setHasParent(false)
      }
    } catch (error) {
      console.error('Error loading parent data:', error)
      // a failed refresh keeps what is on screen; a failed first load is not "not registered"
      setLoadFailed(true)
    } finally {
      setIsLoadingData(false)
    }
  }

  const handleLogout = async () => {
    if (liff) {
      setNavigating(true)
      await liff.logout()
    }
  }

  const navigateTo = (path: string) => {
    setNavigating(true)
    router.push(path)
  }

  const askRemoveRecipient = async (rec: LineRecipient) => {
    const ok = await confirm({
      title: tr('เอา {0} ออก', rec.displayName || said(rec.label) || tr('คำเชิญนี้')),
      description: tr('จะไม่ได้รับแจ้งเตือนและเปิดข้อมูลของบ้านนี้ไม่ได้อีก'),
      confirmText: tr('เอาออก'), destructive: true,
    })
    if (ok) removeRecipient(rec.id)
  }

  // phone / map apps cannot open inside LINE's own page

  const selfField = (key: keyof typeof selfForm, label: string, placeholder: string, inputMode?: 'tel' | 'email') => (
    <div className="space-y-1">
      <Label htmlFor={`self-${key}`} className="text-base">{label}</Label>
      <Input id={`self-${key}`} value={selfForm[key]} onChange={(e) => setSelfForm({ ...selfForm, [key]: e.target.value })} placeholder={placeholder} inputMode={inputMode} className="text-base" />
    </div>
  )

  const calculateAge = (birthdate: any) => {
    let birth: Date;
    
    // Handle different birthdate formats
    if (birthdate?.seconds) {
      birth = new Date(birthdate.seconds * 1000);
    } else if (birthdate?.toDate && typeof birthdate.toDate === 'function') {
      birth = birthdate.toDate();
    } else if (birthdate instanceof Date) {
      birth = birthdate;
    } else if (typeof birthdate === 'string') {
      birth = new Date(birthdate);
    } else {
      console.error('Invalid birthdate format:', birthdate);
      return 0;
    }
    
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    
    return age;
  }

  const formatAddress = (address?: Parent['address']) => {
    if (!address) return tr('ไม่ได้ระบุ')
    
    const parts = [
      address.houseNumber,
      address.street && tr('ถ.{0}', address.street),
      address.subDistrict && tr('แขวง{0}', address.subDistrict),
      address.district && tr('เขต{0}', address.district),
      address.province,
      address.postalCode
    ].filter(Boolean)
    
    return parts.join(' ') || tr('ไม่ได้ระบุ')
  }

  const handleDeleteStudent = async () => {
    if (!deleteStudentData || !parentId) return

    try {
      setIsDeleting(true)
      
      // LINE-verified LIFF route (ownership + primary-account check server-side)
      await liffFetch(
        '/api/liff/student',
        { lineUserId: profile?.userId, studentId: deleteStudentData.id },
        'DELETE'
      )
      
      // Update local state
      setStudents(prev => prev.filter(s => s.id !== deleteStudentData.id))
      
      toast.success(tr('ลบข้อมูลนักเรียนเรียบร้อยแล้ว'))
      setDeleteStudentData(null)
    } catch (error: any) {
      console.error('Error deleting student:', error)
      toast.error(said(error.message) || tr('ไม่สามารถลบข้อมูลได้'))
    } finally {
      setIsDeleting(false)
    }
  }

  // first load: outline of the page, not a blank loader (this is a tab)
  if (liffLoading || !authChecked || isLoadingData) {
    return (
      <>
        <LiffPageHeader title={tr('ครอบครัว')} onBack={() => navigateTo('/liff')} />
        <div className="liff-body">
          <div className="soft-card space-y-3 py-4"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>
          <Skeleton className="h-7 w-40" />
          <div className="soft-card space-y-3 py-4"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
        </div>
      </>
    )
  }

  if (navigating) return <Loading fullScreen size="lg" />

  if (hasParent === null && loadFailed) {
    return (
      <>
        <LiffPageHeader title={tr('ครอบครัว')} onBack={() => navigateTo('/liff')} />
        <div className="liff-body">
          <div className="soft-card space-y-3 py-6 text-center">
            <p>{tr('โหลดข้อมูลไม่สำเร็จ')}</p>
            <Button onClick={() => { setIsLoadingData(true); if (profile?.userId) loadParentData(profile.userId) }}>{tr('ลองใหม่')}</Button>
          </div>
        </div>
      </>
    )
  }

  if (hasParent === false) {
    return (
      <>
        <LiffPageHeader title={tr('ยังไม่ได้ลงทะเบียน')} onBack={() => navigateTo('/liff')} />
        <div className="liff-body">
          <ManBand pose="hello" big={tr('ลงทะเบียนก่อนเริ่มใช้งาน')} />
          <Button size="lg" className="w-full" onClick={() => navigateTo('/liff/register')}><UserPlus />{tr('ลงทะเบียนใหม่')}</Button>
          <LiffSection title={tr('เคยลงทะเบียนที่สาขาแล้ว')}>
            <div className="soft-card space-y-3 py-4">
              <p>{tr('ขอลิงก์เชื่อมบัญชีจากแอดมิน แล้วกดลิงก์นั้นครั้งเดียวก็ใช้ได้เลย')}</p>
              <LineButton onClick={() => openOaChat(liff, forStaff(() => tr('ติดต่อขอเชื่อมบัญชี LINE')))}>{tr('ขอลิงก์ทาง LINE')}</LineButton>
            </div>
          </LiffSection>
        </div>
      </>
    )
  }

  const branches = family?.branches ?? []
  const lineName = isSecondary ? profile?.displayName : parentData?.lineDisplayName || profile?.displayName

  return (
    <>
      <LiffPageHeader
        language
        title={tr('ครอบครัว')}
        onBack={() => navigateTo('/liff')}
        action={<button type="button" className="liff-header-btn -mr-2.5" onClick={handleLogout} aria-label={tr('ออกจากระบบ')}><LogOut /></button>}
      />

      <div className="liff-body">
        {/* ข้อมูลของผู้ปกครองร่วม (account รอง) — เบอร์/อีเมลของเขาเอง โรงเรียนจะได้ติดต่อได้ */}
        {isSecondary && viewerRecipient && (
          <LiffSection title={tr('ข้อมูลของคุณ')} action={!editingSelf && <LiffMore onClick={() => setEditingSelf(true)}>{tr('แก้ไข')}</LiffMore>}>
            <div className="soft-card py-3.5">
              {editingSelf ? (
                <div className="space-y-3">
                  {viewerRecipient.needsContactInfo && <p>{tr('กรอกเบอร์ไว้ให้โรงเรียนติดต่อกลับได้')}</p>}
                  {selfField('fullName', tr('ชื่อ-นามสกุลของคุณ'), tr('เช่น สมชาย ใจดี'))}
                  {selfField('label', tr('ความเกี่ยวข้องกับนักเรียน'), tr('เช่น คุณพ่อ / คุณย่า'))}
                  {selfField('phone', tr('เบอร์โทรศัพท์ *'), '08xxxxxxxx', 'tel')}
                  {selfField('email', tr('อีเมล'), 'you@example.com', 'email')}
                  <div className="flex gap-2 pt-1">
                    <Button onClick={saveSelfInfo} disabled={savingSelf} className="flex-1">{savingSelf ? tr('กำลังบันทึก…') : tr('บันทึก')}</Button>
                    {!viewerRecipient.needsContactInfo && (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setEditingSelf(false)
                          setSelfForm({
                            fullName: viewerRecipient.fullName || '', phone: viewerRecipient.phone || '',
                            email: viewerRecipient.email || '', label: viewerRecipient.label || '',
                          })
                        }}
                      >
                        {tr('ยกเลิก')}
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-lg font-bold">{viewerRecipient.fullName || viewerRecipient.displayName || tr('ยังไม่ได้ระบุชื่อ')}{viewerRecipient.label && ` (${said(viewerRecipient.label)})`}</p>
                  {viewerRecipient.displayName && <p className="text-muted-foreground">{tr('ชื่อ LINE {0}', viewerRecipient.displayName)}</p>}
                  <p className="text-muted-foreground">{viewerRecipient.phone || tr('ยังไม่ได้กรอกเบอร์โทร')}</p>
                  {viewerRecipient.email && <p className="break-all text-muted-foreground">{viewerRecipient.email}</p>}
                </>
              )}
            </div>
          </LiffSection>
        )}

        <LiffSection
          title={tr('ลูก')}
          action={parentId && !isSecondary && <LiffMore onClick={() => navigateTo(`/liff/profile/${parentId}/students/new`)}><Plus className="size-5" />{tr('เพิ่ม')}</LiffMore>}
        >
          <div className="soft-card">
            {students.length === 0 && <p className="soft-card-note">{tr('ยังไม่มีข้อมูลนักเรียน')}</p>}
            {students.map((student) => {
              const allergy = allergyText(student.allergies)
              return (
                <div key={student.id} className="soft-row">
                  <div className="min-w-0 flex-1">
                    <StudentBadge name={student.nickname || student.name} size="md" />
                    <p className="mt-1">{student.name}</p>
                    <p className="text-muted-foreground">{[tr('{0} ขวบ', calculateAge(student.birthdate)), gradeShown(student.gradeLevel), student.schoolName].filter(Boolean).join(' · ')}</p>
                    {allergy && <p className="mt-1"><Pill tone="red" className="whitespace-normal">{tr('แพ้ {0}', allergy.replace(/^แพ้\s*/, ''))}</Pill></p>}
                  </div>
                  {!isSecondary && (
                    <div className="flex shrink-0">
                      <Button size="icon" variant="ghost" aria-label={tr('แก้ไขข้อมูล {0}', student.nickname || student.name)} onClick={() => navigateTo(`/liff/profile/${parentId}/students/${student.id}`)}><Pencil className="size-5" /></Button>
                      <Button size="icon" variant="ghost" aria-label={tr('ลบ {0}', student.nickname || student.name)} onClick={() => setDeleteStudentData(student)}><Trash2 className="size-5 text-muted-foreground" /></Button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </LiffSection>

        <LiffSection
          title={isSecondary ? tr('ผู้ปกครองหลัก') : tr('ผู้ปกครอง')}
          action={parentId && !isSecondary && <LiffMore onClick={() => navigateTo(`/liff/profile/${parentId}`)}>{tr('แก้ไข')}</LiffMore>}
        >
          <div className="soft-card py-3.5">
            <p className="text-lg font-bold">{parentData?.displayName || tr('ยังไม่ได้ระบุชื่อ')}</p>
            {!isSecondary && lineName && <p className="text-muted-foreground">{tr('ชื่อ LINE {0}', lineName)}</p>}
            {parentData?.phone && <p className="text-muted-foreground">{parentData.phone}{parentData.emergencyPhone ? tr(' · ฉุกเฉิน {0}', parentData.emergencyPhone) : ''}</p>}
            {parentData?.email && <p className="break-all text-muted-foreground">{parentData.email}</p>}
            <p className="text-muted-foreground">{tr('ที่อยู่ {0}', formatAddress(parentData?.address))}</p>
            {isSecondary && <p className="mt-2">{tr('คุณเป็นผู้ปกครองร่วม ดูตาราง แจ้งลา และดูผลงานได้ ส่วนข้อมูลครอบครัวแก้จากบัญชีหลัก')}</p>}
          </div>
        </LiffSection>

        {/* ผู้รับแจ้งเตือน LINE เพิ่มเติม (พ่อ/แม่คนที่ 2) — จัดการได้เฉพาะ account หลัก */}
        {!isSecondary && (
          <LiffSection title={tr('ผู้รับแจ้งเตือนทาง LINE')} action={<LiffMore onClick={() => setShowInviteForm(true)}><UserPlus className="size-5" />{tr('เชิญ')}</LiffMore>}>
            <div className="soft-card">
              <div className="soft-row"><span className="min-w-0 flex-1 truncate font-semibold">{lineName || tr('คุณ')}</span><Pill>{tr('หลัก')}</Pill></div>
              {recipients.map((r) => (
                <div key={r.id} className="soft-row">
                  {r.pictureUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.pictureUrl} alt="" className="size-10 shrink-0 rounded-full object-cover" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.displayName || said(r.label) || tr('รอตอบรับคำเชิญ')}</p>
                    <p className="text-muted-foreground">{r.accepted ? said(r.label) || tr('ดูตารางและแจ้งลาได้') : tr('ส่งคำเชิญแล้ว รอกดตอบรับ')}</p>
                  </div>
                  {!r.accepted && r.inviteUrl && <Button variant="ghost" size="icon" aria-label={tr('ส่งคำเชิญอีกครั้ง')} onClick={() => shareInviteUrl(r.inviteUrl!)}><Share2 className="size-5" /></Button>}
                  <Button variant="ghost" size="icon" aria-label={tr('เอาออก')} disabled={removingRecipientId === r.id} onClick={() => askRemoveRecipient(r)}>
                    {removingRecipientId === r.id ? <Loader2 className="size-5 animate-spin" /> : <Trash2 className="size-5 text-muted-foreground" />}
                  </Button>
                </div>
              ))}
            </div>
          </LiffSection>
        )}

        <LiffSection title={tr('ติดต่อโรงเรียน')}>
          <div className="soft-card">
            <LiffRow icon={MessageCircle} tone="green" title={tr('แชทกับแอดมิน')} onClick={() => openOaChat(liff, forStaff(() => tr('สอบถามค่ะ')) + ' ')} />
            {branches.map((b) => (
              <Fragment key={b.id}>
                {b.phone && <LiffRow icon={Phone} tone="blue" title={tr('โทรสาขา{0}', b.name)} text={b.phone} onClick={() => openOutside(liff, `tel:${b.phone!.replace(/[^\d+]/g, '')}`)} />}
                {b.lat != null && b.lng != null && <LiffRow icon={MapPin} tone="orange" title={tr('แผนที่สาขา{0}', b.name)} onClick={() => openOutside(liff, `https://www.google.com/maps/search/?api=1&query=${b.lat},${b.lng}`)} />}
              </Fragment>
            ))}
          </div>
        </LiffSection>
      </div>

      <Dialog open={showInviteForm} onOpenChange={setShowInviteForm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{tr('เชิญผู้รับแจ้งเตือน')}</DialogTitle>
            <DialogDescription className="text-base">{tr('คนที่เชิญจะได้แจ้งเตือนเหมือนคุณ ดูตารางและแจ้งลาได้')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-base">
            <div className="flex gap-2">
              {['พ่อ', 'แม่'].map((l) => (
                <Button key={l} variant={inviteLabel === l ? 'default' : 'secondary'} aria-pressed={inviteLabel === l} onClick={() => setInviteLabel(l)}>{said(l)}</Button>
              ))}
              <Input
                value={['พ่อ', 'แม่'].includes(inviteLabel) ? '' : inviteLabel}
                onChange={(e) => setInviteLabel(e.target.value)}
                placeholder={tr('หรือพิมพ์เอง เช่น คุณยาย')}
                className="min-w-0 flex-1 text-base"
              />
            </div>
            <LineButton onClick={() => { if (!creatingInvite) createInvite() }}>{creatingInvite ? tr('กำลังสร้างคำเชิญ…') : tr('ส่งคำเชิญทาง LINE')}</LineButton>
            <p className="text-center text-muted-foreground">{tr('ลิงก์มีอายุ 3 วัน')}</p>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteStudentData} onOpenChange={() => setDeleteStudentData(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr('ลบข้อมูล {0}', deleteStudentData?.nickname || deleteStudentData?.name)}</AlertDialogTitle>
            <AlertDialogDescription className="text-base">{tr('ลบแล้วเอากลับมาไม่ได้')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>{tr('ยกเลิก')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteStudent} disabled={isDeleting} className="bg-destructive hover:bg-destructive/90">{isDeleting ? tr('กำลังลบ…') : tr('ลบ')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export default function ProfilePage() {
  return <ProfileContent />
}
