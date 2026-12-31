'use client'

// หัวหน้าจอของแอปผู้ปกครอง (LIFF) — แถบแดงแถวเดียว: โลโก้ขาว (หรือปุ่มย้อนกลับ) · ชื่อหน้า · ปุ่มขวา
// Every parent page uses this one (owner approved the red bar 31 Dec 2026). Look: `.liff-header*` in globals.css.

import { ChevronLeft } from 'lucide-react'
import { cn } from '@/lib/utils'

export function LiffPageHeader({
  title,
  onBack,
  action,
  className,
  children,
}: {
  title: React.ReactNode
  /** ใส่เมื่อหน้านั้นเป็นหน้าย่อย (แท็บหลักไม่ต้องมีปุ่มกลับ) */
  onBack?: () => void
  /** ปุ่มมุมขวา: แท็บหลัก = <ProfileButton />, หน้าอื่นเช่น ออกจากระบบ — use class `liff-header-btn` */
  action?: React.ReactNode
  className?: string
  /** page intro in the red, under the bar (trip name, place, dates …) */
  children?: React.ReactNode
}) {
  // eslint-disable-next-line @next/next/no-img-element
  const mark = <img src="/logo-just-logo.svg" alt="CodeLab" className="liff-header-logo brand-white" />
  return (
    <header className={cn('liff-header', className)}>
      <div className="liff-header-bar">
        {onBack ? (
          <button type="button" onClick={onBack} className="liff-header-btn -ml-2.5" aria-label="ย้อนกลับ">
            <ChevronLeft />
          </button>
        ) : mark}
        <h1 className="liff-header-title">{title}</h1>
        {action ?? (onBack ? mark : null)}
      </div>
      {children && <div className="liff-header-intro">{children}</div>}
    </header>
  )
}
