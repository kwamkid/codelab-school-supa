// app/api/admin/chat/hours/route.ts
// Chat team working hours (settings.key = 'chat_hours') — reply time in /reports/chat-admins
// counts only inside them (SQL chat_business_seconds). PUT { open:'HH:MM', close:'HH:MM', days:[0..6] } (0 = Sunday).
// super_admin only.

import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin, bearer } from '@/lib/server/admin-auth'
import { restInsert, restPatch, restSelect } from '@/lib/supabase/rest'

export const dynamic = 'force-dynamic'

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

export async function PUT(request: NextRequest) {
  const auth = await requireSuperAdmin(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const body = await request.json().catch(() => ({}))
  const open = String(body.open || '').slice(0, 5)
  const close = String(body.close || '').slice(0, 5)
  const days = Array.isArray(body.days)
    ? [...new Set(body.days.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
    : []
  if (!HHMM.test(open) || !HHMM.test(close) || open >= close) {
    return NextResponse.json({ error: 'เวลาเปิด–ปิดไม่ถูกต้อง' }, { status: 400 })
  }
  if (!days.length) return NextResponse.json({ error: 'เลือกอย่างน้อย 1 วัน' }, { status: 400 })

  const value = { open, close, days }
  try {
    const existing = await restSelect('settings', { key: 'eq.chat_hours', select: 'id' })
    if (existing.length) {
      await restPatch('settings', { key: 'eq.chat_hours' }, { value, updated_at: new Date().toISOString() })
    } else {
      await restInsert('settings', { key: 'chat_hours', value, description: 'Chat team working hours' })
    }
    return NextResponse.json({ ok: true, value })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'บันทึกไม่สำเร็จ' }, { status: 500 })
  }
}
