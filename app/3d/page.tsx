'use client'

// Students' 3D builder: sign in with student code + PIN, then the same builder the teachers use
// (own models only, no file import). Data: /api/student/* (cookie).

import { Suspense, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Eye, EyeOff, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageLoading } from '@/components/ui/loading'
import { PinInput } from '@/components/ui/pin-input'
import { LanguageSwitcher } from '@/components/ui/language-switcher'
import { usePageLanguage } from '@/hooks/usePageLanguage'
import { ManBand } from '@/components/liff/parts'
import { LiffPageHeader } from '@/components/liff/page-header'
import { useAppShellViewport } from '@/hooks/useAppShellViewport'
import { said, tr } from '@/lib/i18n'

const Builder = dynamic(() => import('@/components/vex/builder/builder'), { ssr: false, loading: () => <PageLoading /> })

interface Student {
  id: string
  name: string
  code: string
}
const SESSION = '/api/student/session'

function SignIn({ onDone }: { onDone: (s: Student) => void }) {
  const [code, setCode] = useState('')
  const [pin, setPin] = useState('')
  const [shown, setShown] = useState(false)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const busy = useRef(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy.current) return
    busy.current = true
    setSending(true)
    setError('')
    try {
      const res = await fetch(SESSION, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, pin }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(said(json.error) || tr('เข้าสู่ระบบไม่สำเร็จ'))
      onDone(json.student)
    } catch (err) {
      setError(err instanceof TypeError ? tr('เชื่อมต่อไม่สำเร็จ ลองอีกครั้ง') : (err as Error).message)
      setPin('')
    } finally {
      busy.current = false
      setSending(false)
    }
  }
  return (
    <main className="student-door app-shell">
      <LanguageSwitcher className="student-door-lang" />
      <div className="student-door-in">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="CodeLab" className="h-9 w-auto self-center" />
        <ManBand pose="hello" small={tr('มาต่อหุ่นยนต์กัน')} big="VEX 3D" />
        <form onSubmit={submit} className="soft-card space-y-4 py-5 text-base">
          <div className="space-y-2">
            <Label htmlFor="code" className="text-base">{tr('รหัสนักเรียน')}</Label>
            <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder={tr('เช่น CL0123')} autoComplete="username" autoCapitalize="characters" spellCheck={false} maxLength={12} className="text-lg uppercase placeholder:normal-case" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pin" className="text-base">PIN</Label>
            <div className="flex gap-1">
              <PinInput id="pin" value={pin} onChange={setPin} hidden={!shown} className="min-w-0 flex-1" />
              <Button type="button" variant="ghost" size="icon" aria-label={shown ? tr('ซ่อน PIN') : tr('ดู PIN')} onClick={() => setShown(!shown)}>{shown ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</Button>
            </div>
          </div>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={sending || !code.trim() || pin.length < 6}>{sending ? tr('กำลังเข้า…') : tr('เข้าเล่น')}</Button>
        </form>
        <p className="text-center text-muted-foreground">{tr('PIN อยู่ในแอป CodeLab ของผู้ปกครอง เมนู "เพิ่มเติม"')}</p>
      </div>
    </main>
  )
}

export default function StudentBuilderPage() {
  useAppShellViewport()
  usePageLanguage()
  const confirm = useConfirm()
  const [student, setStudent] = useState<Student | null | undefined>(undefined)

  useEffect(() => {
    document.documentElement.classList.add('liff-theme')
    fetch(SESSION).then((r) => r.json()).then((j) => setStudent(j.student ?? null)).catch(() => setStudent(null))
    return () => document.documentElement.classList.remove('liff-theme')
  }, [])

  const leave = async () => {
    if (!(await confirm({ title: tr('ออกจากระบบ?'), description: tr('โมเดลที่ยังไม่บันทึกจะอยู่ในเครื่องนี้ กลับมาเข้าใหม่แล้วต่อได้'), confirmText: tr('ออก') }))) return
    const res = await fetch(SESSION, { method: 'DELETE' }).catch(() => null)
    if (!res?.ok) return void toast.error(tr('ออกจากระบบไม่สำเร็จ ลองอีกครั้ง'))
    window.history.replaceState(null, '', window.location.pathname)
    setStudent(null)
  }

  if (student === undefined) return <PageLoading />
  if (!student) return <SignIn onDone={setStudent} />
  return (
    <div className="app-shell overflow-hidden">
      <Suspense fallback={<PageLoading />}>
        <Builder
          key={student.id}
          student={student}
          top={<LiffPageHeader className="student-bar" title={tr('สวัสดี {0}', student.name)} action={<button type="button" className="liff-header-btn -mr-2.5" aria-label={tr('ออกจากระบบ')} onClick={leave}><LogOut /></button>} />}
        />
      </Suspense>
    </div>
  )
}
