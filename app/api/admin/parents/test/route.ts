// app/api/admin/parents/test/route.ts
// Admin test mode of the parent signup form (pattern: lib/server/form-test.ts).
//   POST   { action: 'register', parentName, parentPhone, student } → is_test family, no LINE id
//   DELETE → remove every signup test family

import { NextResponse } from 'next/server'
import { requireFormTester } from '@/lib/server/form-test'
import { clearSignupTestData, registerTestFamily } from '@/lib/supabase/services/form-test-family'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const t = await requireFormTester(request)
  const actor = t.actor
  if (!actor) return NextResponse.json({ success: false, error: t.error }, { status: t.status })
  try {
    const body = await request.json()
    if (body.action !== 'register') return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 })
    const result = await registerTestFamily(actor, { parentName: body.parentName, parentPhone: body.parentPhone, student: body.student || {} })
    return NextResponse.json({ success: true, ...result })
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'failed' }, { status: e?.status || 500 })
  }
}

export async function DELETE(request: Request) {
  const t = await requireFormTester(request)
  if (!t.actor) return NextResponse.json({ error: t.error }, { status: t.status })
  try {
    return NextResponse.json({ ok: true, removed: await clearSignupTestData() })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
