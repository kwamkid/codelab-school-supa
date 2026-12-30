// app/api/admin/marketing/plans/[slug]/route.ts
// Chosen rounds of a marketing plan (settings.key = 'marketing_plan:<slug>'), super_admin only.
// GET → { rounds } · PUT { rounds: { 'go:muangthong': ['10:30'], … } } — unknown keys/times are dropped.

import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin, bearer } from '@/lib/server/admin-auth'
import { restInsert, restPatch, restSelect } from '@/lib/supabase/rest'
import { MARKETING_PLANS, cleanRounds } from '@/lib/marketing/plans'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ slug: string }> }
const keyOf = (slug: string) => `marketing_plan:${slug}`

export async function GET(request: NextRequest, ctx: Ctx) {
  const params = await ctx.params
  const auth = await requireSuperAdmin(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  const plan = MARKETING_PLANS.find((p) => p.slug === params.slug)
  if (!plan) return NextResponse.json({ error: 'ไม่พบแผนนี้' }, { status: 404 })
  try {
    const [row] = await restSelect('settings', { key: `eq.${keyOf(plan.slug)}`, select: 'value' })
    return NextResponse.json({ rounds: row ? cleanRounds(plan, (row as { value?: { rounds?: unknown } }).value?.rounds) : plan.defaultRounds })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'โหลดไม่สำเร็จ' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest, ctx: Ctx) {
  const params = await ctx.params
  const auth = await requireSuperAdmin(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  const plan = MARKETING_PLANS.find((p) => p.slug === params.slug)
  if (!plan) return NextResponse.json({ error: 'ไม่พบแผนนี้' }, { status: 404 })
  const body = await request.json().catch(() => ({}))
  const rounds = cleanRounds(plan, body.rounds)
  const key = keyOf(plan.slug)
  try {
    const existing = await restSelect('settings', { key: `eq.${key}`, select: 'id' })
    if (existing.length) await restPatch('settings', { key: `eq.${key}` }, { value: { rounds }, updated_at: new Date().toISOString() })
    else await restInsert('settings', { key, value: { rounds }, description: `Marketing plan rounds: ${plan.slug}` })
    return NextResponse.json({ rounds })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ' }, { status: 500 })
  }
}
