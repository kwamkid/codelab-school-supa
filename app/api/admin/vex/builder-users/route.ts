// app/api/admin/vex/builder-users/route.ts — people of VEX Builder and their rights there (super_admin only).
// GET → { people } · PATCH { id, role: admin | coach | player }. The list and the rules live in that system (lib/server/people.ts there).

import { NextRequest, NextResponse } from 'next/server'
import { bearer, requireSuperAdmin } from '@/lib/server/admin-auth'
import { askPeople } from '@/lib/server/vex-builder'

export const dynamic = 'force-dynamic'

async function answer(request: NextRequest, change?: (body: { id?: unknown; role?: unknown } | null) => { id: string; role: string }) {
  const auth = await requireSuperAdmin(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  try {
    const { status, body } = await askPeople(auth.adminId!, change?.(await request.json().catch(() => ({}))))
    return NextResponse.json(body, { status })
  } catch (e) {
    console.error('[vex/builder-users]', e)
    return NextResponse.json({ error: 'ติดต่อ VEX Builder ไม่ได้ ลองอีกครั้ง' }, { status: 502 })
  }
}

export const GET = (request: NextRequest) => answer(request)
export const PATCH = (request: NextRequest) => answer(request, (b) => ({ id: String(b?.id ?? ''), role: String(b?.role ?? '') }))
