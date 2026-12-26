'use client'

// หัวหน้าจอของแอปผู้ปกครอง (LIFF) — แถบขาว + โลโก้ CodeLab เต็ม (มีตัวหนังสือ) ตรงกลาง แล้วชื่อหน้าอยู่บรรทัดล่าง
//
// ทุกหน้าใช้ตัวนี้ตัวเดียว (เดิมแต่ละหน้าปั้น <div className="bg-primary ..."> เอง
// ทำให้ระยะ/ขนาดตัวอักษรเพี้ยนกันทีละนิด). ปุ่มย้อนกลับกับปุ่มขวาเป็นออปชัน

import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'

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
  /** ปุ่มมุมขวา เช่น ออกจากระบบ */
  action?: React.ReactNode
  className?: string
  /** page intro shown inside the red title band, under the title (trip name, place, dates …) */
  children?: React.ReactNode
}) {
  // owner 2026-12-26: white bar with the full CodeLab logo centred; the page title moved under it
  return (
    <div className={className}>
      <div className="liff-header">
        <div className="liff-header-side">
          {onBack && (
            <Button variant="ghost" size="icon" onClick={onBack} className="-ml-2" aria-label="ย้อนกลับ">
              <ChevronLeft className="h-6 w-6" />
            </Button>
          )}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="CodeLab" className="liff-header-logo" />
        <div className="liff-header-side justify-end">{action}</div>
      </div>
      <div className="liff-page-title">
        <h1 className="liff-page-title-text">{title}</h1>
        {children}
      </div>
    </div>
  )
}
