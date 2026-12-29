'use client'

// แบรนด์บุ๊ก CodeLab (all staff, owner 30 Dec 2026) — the page rendered by the /brand-book skill, shown full-bleed.
// Phone layout (home of buttons, one chapter per screen, bottom bar) lives inside the document itself.
// Update it: edit the .md in Dropbox → render → scripts/marketing/upload-brand-book.mjs (no deploy needed).

import { useAdminJson } from '@/hooks/useAdminJson'
import { RoleGate } from '@/components/auth/role-gate'
import { DocFrame } from '@/components/ui/html-frame'
import { PageLoading } from '@/components/ui/loading'
import { EmptyState } from '@/components/ui/empty-state'
import { BookOpen } from 'lucide-react'

export default function BrandBookPage() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin', 'teacher']}>
      <BrandBook />
    </RoleGate>
  )
}

function BrandBook() {
  const { data, loading } = useAdminJson<{ html: string }>('/api/admin/marketing/brand-book')

  if (loading && !data) return <PageLoading />
  if (!data) return <EmptyState icon={BookOpen} title="เปิดแบรนด์บุ๊กไม่ได้" description="ลองโหลดหน้านี้ใหม่อีกครั้ง" />
  return <DocFrame html={data.html} title="แบรนด์บุ๊ก CodeLab" />
}
