'use client'

// A trip's info page (HTML built from the organizer's PDF/slides) — the central HtmlFrame with the
// trip's empty text. Used by the parent LIFF form.

import { HtmlFrame } from '@/components/ui/html-frame'

export function TripInfoFrame({ html }: { html: string | null | undefined }) {
  if (!html?.trim()) return <p className="text-gray-500">ยังไม่มีข้อมูลงาน</p>
  return <HtmlFrame html={html} title="ข้อมูลงาน" />
}
