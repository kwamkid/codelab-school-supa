'use client'

// Language of the parent app (ไทย · English · 中文).
// LiffLanguage wraps every /liff page: the server draws Thai, so the page waits for the browser before it is drawn
// (same logo as LiffProvider's own loading). Pages without the red header get the flag in the corner.

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { LanguageSwitcher } from '@/components/ui/language-switcher'
import { Loading } from '@/components/ui/loading'
import { hasDraft } from '@/components/ui/stale-page-overlay'
import { usePageLanguage } from '@/hooks/usePageLanguage'
import { tr } from '@/lib/i18n/parent'

/** The flag button; asks first when something typed would be lost. */
export function LiffLanguageButton({ className }: { className?: string }) {
  const confirm = useConfirm()
  return (
    <LanguageSwitcher
      className={className}
      before={() => !hasDraft() || confirm({ title: tr('เปลี่ยนภาษาตอนนี้?'), description: tr('หน้าจะโหลดใหม่ ข้อมูลที่กรอกไว้และยังไม่ได้บันทึกจะหายไป'), confirmText: tr('เปลี่ยนภาษา') })}
    />
  )
}

const NO_HEADER = ['/liff/register', '/liff/trial', '/liff/events', '/liff/link-account']

export function LiffLanguage({ children }: { children: ReactNode }) {
  usePageLanguage()
  const pathname = usePathname()
  const [ready, setReady] = useState(false)
  useEffect(() => { setReady(true) }, [])
  if (!ready) return <Loading fullScreen size="lg" />
  return (
    <>
      {NO_HEADER.some((p) => pathname.startsWith(p)) && <LiffLanguageButton className="lang-corner" />}
      {children}
    </>
  )
}
