// lib/vex/trips.ts
// Server data layer for VEX overseas trips (vex.trips + children). Service role only.
//   Admin: listTrips / getTripAdmin / createTrip / updateTrip / deleteTrip / reviewPayment / addRefund / pendingSlipCount
//   LIFF : getTripForParent / saveTripRegistration / cancelTripRegistration / addTripSlip (actor = parent LINE id or admin test mode)
//   Test : clearTripTestData — test rows are is_test, out of listTrips counts + the pending-slip badge
// Money rules live in lib/vex/trip-pricing.ts — never re-derive totals here.

import { createServiceClient } from '@/lib/supabase/server'
import type { FormTestActor } from '@/lib/server/form-test'
import { billingRpc } from '@/lib/server/billing'
import { vexDb } from '@/lib/vex/supabase'
import { getViewerContext } from '@/lib/supabase/services/liff-data'
import { nightDates, priceTrip, tripBalance } from '@/lib/vex/trip-pricing'
import { addDaysYmd, bangkokToday, formatBaht, formatMoney } from '@/lib/format'
import { PUBLIC_APP_ORIGIN } from '@/lib/app-origin'
import { getOrCreateTripShortLink } from '@/lib/supabase/services/short-links'
import { getParentLineIds } from '@/lib/supabase/services/line-notifications'
import { enqueueLineText } from '@/lib/supabase/services/line-queue'
import { LEVELS } from '@/lib/vex/types'
export { listSeasons } from '@/lib/vex/seasons'

export const TRIP_SLIP_BUCKET = 'vex-trip-slips'

import type { Trip, TripConfig, TripHotel, TripItem, TripRoomType, TripTransfer, TripRegistrationInput, TripAdjustment } from '@/lib/vex/trip-types'
export type * from '@/lib/vex/trip-types'

const num = (v: unknown) => Number(v) || 0
const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
const txt = (v: unknown, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

function check<T>(res: { data: T; error: any }): T {
  if (res.error) throw new Error(res.error.message || 'database error')
  return res.data
}

// ---- config ---------------------------------------------------------------

const numOrNull = (v: unknown) => (v == null || v === '' ? null : Number(v))

export async function loadTripConfig(tripId: string): Promise<TripConfig | null> {
  const db = vexDb()
  const trip = check(await db.from('trips').select('*').eq('id', tripId).maybeSingle()) as Trip | null
  if (!trip) return null
  const [hotels, transfers, items] = await Promise.all([
    db.from('trip_hotels').select('*').eq('trip_id', tripId).order('sort_order'),
    db.from('trip_transfers').select('*').eq('trip_id', tripId).order('sort_order'),
    db.from('trip_items').select('*').eq('trip_id', tripId).order('sort_order'),
  ])
  const hotelRows = (check(hotels) || []) as TripHotel[]
  const hotelIds = hotelRows.map((h) => h.id)
  const rooms = hotelIds.length
    ? ((check(await db.from('trip_room_types').select('*').in('hotel_id', hotelIds).order('sort_order')) || []) as TripRoomType[])
    : []
  return {
    ...trip,
    coach_fee_per_kid: num(trip.coach_fee_per_kid),
    fx_rate: num(trip.fx_rate) || 1,
    markup_percent: num(trip.markup_percent),
    markup_per_family: num(trip.markup_per_family),
    venue_lat: numOrNull(trip.venue_lat),
    venue_lng: numOrNull(trip.venue_lng),
    hotels: hotelRows.map((h) => ({
      ...h,
      lat: numOrNull(h.lat), lng: numOrNull(h.lng),
      breakfast_price: numOrNull(h.breakfast_price), dinner_price: numOrNull(h.dinner_price), extra_bed_pct: num(h.extra_bed_pct), kid_breakfast_free: h.kid_breakfast_free === true,
      roomTypes: rooms.filter((r) => r.hotel_id === h.id).map((r) => ({
        ...r,
        price_per_night: num(r.price_per_night),
        price_by_dow: Object.fromEntries(Object.entries(r.price_by_dow || {}).map(([k, v]) => [k, num(v)])),
        breakfast_included: num(r.breakfast_included),
      })),
    })),
    transfers: ((check(transfers) || []) as TripTransfer[]).map((t) => ({ ...t, price: num(t.price) })),
    items: ((check(items) || []) as TripItem[]).map((it) => ({ ...it, price: num(it.price), dates: it.dates || [] })),
  }
}

export function tripIsEditable(trip: Pick<Trip, 'deadline' | 'is_open'>): boolean {
  return trip.is_open && new Date(trip.deadline).getTime() > Date.now()
}

// ---- admin ----------------------------------------------------------------

export async function listTrips() {
  const db = vexDb()
  const trips = (check(await db.from('trips').select('*').order('created_at', { ascending: false })) || []) as Trip[]
  if (trips.length === 0) return []
  const regs = (check(await db.from('trip_registrations').select('id, trip_id, status, total_amount').in('trip_id', trips.map((t) => t.id)).eq('is_test', false)) || []) as any[]
  const regIds = regs.map((r) => r.id)
  const pays = regIds.length
    ? ((check(await db.from('trip_payments').select('registration_id, kind, amount, status').in('registration_id', regIds)) || []) as any[])
    : []
  return trips.map((t) => {
    const mine = regs.filter((r) => r.trip_id === t.id && r.status === 'submitted')
    let paidFull = 0
    let pendingSlips = 0
    for (const r of mine) {
      const p = pays.filter((x) => x.registration_id === r.id)
      const b = tripBalance(num(r.total_amount), p)
      if (b.state === 'paid') paidFull++
      pendingSlips += p.filter((x) => x.status === 'pending').length
    }
    return { ...t, registrations: mine.length, paidFull, pendingSlips }
  })
}

export async function pendingSlipCount(): Promise<number> {
  const { count } = await vexDb().from('trip_payments').select('id, trip_registrations!inner(is_test)', { count: 'exact', head: true }).eq('status', 'pending').eq('trip_registrations.is_test', false)
  return count || 0
}

export async function getTripAdmin(tripId: string) {
  const cfg = await loadTripConfig(tripId)
  if (!cfg) return null
  const db = vexDb()
  const regs = (check(await db.from('trip_registrations').select('*').eq('trip_id', tripId).order('created_at')) || []) as any[]
  const regIds = regs.map((r) => r.id)
  const [travRes, payRes] = regIds.length
    ? await Promise.all([
      db.from('trip_travelers').select('*').in('registration_id', regIds).order('sort_order'),
      db.from('trip_payments').select('*').in('registration_id', regIds).order('created_at'),
    ])
    : [{ data: [], error: null }, { data: [], error: null }]
  const travelers = (check(travRes as any) || []) as any[]
  const payments = (check(payRes as any) || []) as any[]

  // family names (public.parents, read-only) + kid names (public.students)
  const supabase = createServiceClient() as any
  const parentIds = Array.from(new Set(regs.map((r) => r.parent_id)))
  const studentIds = Array.from(new Set(travelers.map((t) => t.student_id).filter(Boolean)))
  const [{ data: parents }, { data: students }] = await Promise.all([
    parentIds.length ? supabase.from('parents').select('id, display_name, line_display_name, phone').in('id', parentIds) : { data: [] },
    studentIds.length ? supabase.from('students').select('id, name, nickname').in('id', studentIds) : { data: [] },
  ])
  const parentById = new Map<string, any>((parents || []).map((p: any) => [p.id, p]))
  const branchName = await branchNames(Array.from(new Set(regs.map((r) => r.branch_id).filter(Boolean))))
  const studentById = new Map<string, any>([...(students || []), ...TRIP_TEST_KIDS].map((s: any) => [s.id, s]))
  const teamIds = Array.from(new Set(travelers.map((t) => t.team_id).filter(Boolean)))
  const teamRows = teamIds.length ? ((check(await db.from('teams').select('id, team_number').in('id', teamIds)) || []) as any[]) : []
  const teamNumber = new Map<string, string>(teamRows.map((t) => [t.id, t.team_number]))

  // signed slip URLs (private bucket, 1 h)
  const slipPaths = payments.map((p) => p.slip_path).filter(Boolean) as string[]
  const signed = new Map<string, string>()
  if (slipPaths.length) {
    const { data } = await supabase.storage.from(TRIP_SLIP_BUCKET).createSignedUrls(slipPaths, 3600)
    for (const s of data || []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl)
  }

  const registrations = regs.map((r) => {
    const p = parentById.get(r.parent_id)
    const pays = payments.filter((x) => x.registration_id === r.id).map((x) => ({ ...x, amount: num(x.amount), slipUrl: x.slip_path ? signed.get(x.slip_path) || null : null }))
    const trav = travelers.filter((t) => t.registration_id === r.id).map((t) => {
      const s = t.student_id ? studentById.get(t.student_id) : null
      return { ...t, studentName: s ? s.nickname || s.name : null, teamNumber: t.team_id ? teamNumber.get(t.team_id) || null : null }
    })
    return {
      ...r,
      total_amount: num(r.total_amount),
      familyName: r.is_test ? r.contact_name || 'สมศรี ใจดี' : p?.display_name || p?.line_display_name || r.contact_name || 'ผู้ปกครอง',
      familyPhone: r.contact_phone || p?.phone || null,
      branchName: r.branch_id ? branchName.get(r.branch_id) || null : null,
      travelers: trav,
      payments: pays,
      balance: tripBalance(num(r.total_amount), pays),
    }
  })
  return { trip: cfg, registrations }
}

const coord = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const priceOrNull = (v: unknown) => (v == null || v === '' ? null : num(v))
const dateList = (v: unknown) => (Array.isArray(v) ? Array.from(new Set(v.map(ymd).filter(Boolean) as string[])).sort() : [])

function tripRow(body: any) {
  return {
    name: txt(body.name, 200) || 'ทริปใหม่',
    country_code: typeof body.country_code === 'string' && /^[A-Z]{2}$/.test(body.country_code) ? body.country_code : null,
    city: txt(body.city, 120),
    ...(typeof body.season === 'string' && /^\d{4}-\d{4}$/.test(body.season) ? { season: body.season } : {}),
    levels: Array.isArray(body.levels) ? body.levels.filter((l: unknown) => typeof l === 'string' && (LEVELS as string[]).includes(l)) : [],
    date_start: ymd(body.date_start),
    date_end: ymd(body.date_end),
    deadline: body.deadline || new Date(Date.now() + 14 * 86_400_000).toISOString(),
    is_open: body.is_open !== false,
    info_html: typeof body.info_html === 'string' ? body.info_html : null,
    coach_fee_per_kid: num(body.coach_fee_per_kid),
    currency: typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) ? body.currency : 'THB',
    fx_rate: num(body.fx_rate) > 0 ? num(body.fx_rate) : 1,
    vat_mode: body.vat_mode === 'inclusive' ? 'inclusive' : 'none',
    markup_percent: Math.max(0, num(body.markup_percent)),
    markup_per_family: Math.max(0, num(body.markup_per_family)),
    venue_name: txt(body.venue_name, 200),
    venue_lat: coord(body.venue_lat),
    venue_lng: coord(body.venue_lng),
    notices: txt(body.notices, 4000),
    refund_terms: txt(body.refund_terms, 4000),
  }
}

export async function createTrip(body: any): Promise<string> {
  const row = check(await vexDb().from('trips').insert(tripRow(body)).select('id').single()) as { id: string }
  await saveTripChildren(row.id, body)
  await saveTripItems(row.id, body)
  return row.id
}

export async function updateTrip(tripId: string, body: any) {
  check(await vexDb().from('trips').update({ ...tripRow(body), updated_at: new Date().toISOString() }).eq('id', tripId))
  await saveTripChildren(tripId, body)
  await saveTripItems(tripId, body)
  await repriceTrip(tripId)
}

export async function deleteTrip(tripId: string) {
  const { error } = await vexDb().from('trips').delete().eq('id', tripId)
  if (error?.code === '23503') throw new Error('ทริปนี้มีเอกสารหรือรายการโอนเงินแล้ว ลบไม่ได้ ให้ปิดรับฟอร์มแทน')
  if (error) throw new Error(error.message)
}

/**
 * Sync hotels/room types/transfers by id: rows with an id are updated (keeps parents' picks),
 * rows without are inserted, rows that disappeared are deleted (FK on registrations → set null).
 */
async function saveTripChildren(tripId: string, body: any) {
  const db = vexDb()
  if (Array.isArray(body.hotels)) {
    const existing = ((check(await db.from('trip_hotels').select('id').eq('trip_id', tripId)) || []) as any[]).map((h) => h.id)
    const keep: string[] = []
    for (const [i, h] of (body.hotels as any[]).entries()) {
      const row = {
        trip_id: tripId, name: txt(h.name, 200) || 'โรงแรม', note: txt(h.note, 1000), sort_order: i,
        stars: txt(h.stars, 20), location_note: txt(h.location_note, 300), lat: coord(h.lat), lng: coord(h.lng), map_url: txt(h.map_url, 1000),
        breakfast_price: priceOrNull(h.breakfast_price), dinner_price: priceOrNull(h.dinner_price), kid_breakfast_free: h.kid_breakfast_free === true,
        extra_bed_pct: h.extra_bed_pct == null || h.extra_bed_pct === '' ? 50 : num(h.extra_bed_pct), badge: txt(h.badge, 60),
      }
      let hotelId: string = h.id && existing.includes(h.id) ? h.id : ''
      if (hotelId) check(await db.from('trip_hotels').update(row).eq('id', hotelId))
      else hotelId = (check(await db.from('trip_hotels').insert(row).select('id').single()) as any).id
      keep.push(hotelId)

      const existingRooms = ((check(await db.from('trip_room_types').select('id').eq('hotel_id', hotelId)) || []) as any[]).map((r) => r.id)
      const keepRooms: string[] = []
      for (const [j, r] of ((h.roomTypes || []) as any[]).entries()) {
        const dow: Record<string, number> = {}
        for (const [k, v] of Object.entries(r.price_by_dow || {})) if (/^[0-6]$/.test(k) && v != null && v !== '') dow[k] = num(v)
        const rrow = {
          hotel_id: hotelId, name: txt(r.name, 120) || 'ห้อง', capacity: r.capacity ? Math.round(num(r.capacity)) : null, price_per_night: num(r.price_per_night), sort_order: j,
          price_by_dow: dow, breakfast_included: Math.max(0, Math.round(num(r.breakfast_included))), extra_bed_allowed: r.extra_bed_allowed !== false,
        }
        if (r.id && existingRooms.includes(r.id)) { check(await db.from('trip_room_types').update(rrow).eq('id', r.id)); keepRooms.push(r.id) }
        else keepRooms.push((check(await db.from('trip_room_types').insert(rrow).select('id').single()) as any).id)
      }
      const dropRooms = existingRooms.filter((id) => !keepRooms.includes(id))
      if (dropRooms.length) check(await db.from('trip_room_types').delete().in('id', dropRooms))
    }
    const drop = existing.filter((id) => !keep.includes(id))
    if (drop.length) check(await db.from('trip_hotels').delete().in('id', drop))
  }

  if (Array.isArray(body.transfers)) {
    const existing = ((check(await db.from('trip_transfers').select('id').eq('trip_id', tripId)) || []) as any[]).map((t) => t.id)
    const keep: string[] = []
    for (const [i, t] of (body.transfers as any[]).entries()) {
      const row = {
        trip_id: tripId,
        direction: t.direction === 'departure' ? 'departure' : 'arrival',
        city: txt(t.city, 120) || '-',
        route: txt(t.route, 300),
        schedule_note: txt(t.schedule_note, 300),
        price: num(t.price),
        min_families: t.min_families ? Math.round(num(t.min_families)) : null,
        sort_order: i,
        price_unit: t.price_unit === 'person' ? 'person' : 'family',
        ticket_kind: t.ticket_kind === 'train' ? 'train' : 'flight',
        hotel_guests_only: !!t.hotel_guests_only,
      }
      if (t.id && existing.includes(t.id)) { check(await db.from('trip_transfers').update(row).eq('id', t.id)); keep.push(t.id) }
      else keep.push((check(await db.from('trip_transfers').insert(row).select('id').single()) as any).id)
    }
    const drop = existing.filter((id) => !keep.includes(id))
    if (drop.length) check(await db.from('trip_transfers').delete().in('id', drop))
  }
}

/** trip_items synced by id like hotels (parents' picks reference item ids inside jsonb). */
async function saveTripItems(tripId: string, body: any) {
  if (!Array.isArray(body.items)) return
  const db = vexDb()
  const existing = ((check(await db.from('trip_items').select('id').eq('trip_id', tripId)) || []) as any[]).map((t) => t.id)
  const keep: string[] = []
  for (const [i, it] of (body.items as any[]).entries()) {
    const row = {
      trip_id: tripId, name: txt(it.name, 200) || 'รายการ', note: txt(it.note, 500),
      unit: ['person', 'kid', 'adult', 'family'].includes(it.unit) ? it.unit : 'person',
      dates: dateList(it.dates), required: !!it.required, price: num(it.price), sort_order: i,
    }
    if (it.id && existing.includes(it.id)) { check(await db.from('trip_items').update(row).eq('id', it.id)); keep.push(it.id) }
    else keep.push((check(await db.from('trip_items').insert(row).select('id').single()) as any).id)
  }
  const drop = existing.filter((id) => !keep.includes(id))
  if (drop.length) check(await db.from('trip_items').delete().in('id', drop))
}

/**
 * Review a slip. Real families go through the billing engine: confirm = the paper (deposit paper / receipt / tax
 * invoice) is issued with it, reject after confirm = that paper is cancelled. Test rows only change status.
 */
export async function reviewPayment(
  paymentId: string, status: 'confirmed' | 'rejected' | 'pending', admin: { id: string; name: string }, note?: string | null,
): Promise<{ document: { kind: string; id?: string; number: string } | null }> {
  const pay = check(await vexDb().from('trip_payments').select('registration_id, status, transferred_at, trip_registrations(is_test)').eq('id', paymentId).maybeSingle()) as any
  if (!pay) throw new Error('ไม่พบสลิปนี้')
  const adminName = admin.name
  if (!pay.trip_registrations?.is_test) {
    if (status === 'confirmed') {
      const day = ymd(String(pay.transferred_at || '').slice(0, 10))
      return billingRpc('billing_receive_trip', {
        p_registration: pay.registration_id, p_payment: paymentId, p_amount: null, p_method: 'bank_transfer', p_paid_on: day && day <= bangkokToday() ? day : bangkokToday(),
        p_note: null, p_admin: admin.id, p_admin_name: adminName,
      })
    }
    if (status === 'pending' && pay.status === 'confirmed') throw new Error('สลิปนี้ออกเอกสารแล้ว ถ้ายอดผิดให้กด "ไม่ผ่าน"')
    if (status === 'rejected') {
      return { document: await billingRpc('billing_cancel_trip_payment', { p_payment: paymentId, p_reason: note || 'สลิปไม่ผ่าน', p_admin: admin.id, p_admin_name: adminName }) }
    }
  }
  check(await vexDb().from('trip_payments').update({
    status,
    note: note ?? undefined,
    reviewed_by: status === 'pending' ? null : adminName,
    reviewed_at: status === 'pending' ? null : new Date().toISOString(),
  }).eq('id', paymentId))
  return { document: null }
}

/** Admin records a refund it has already transferred back (confirmed at once). */
export async function addRefund(registrationId: string, amount: number, adminName: string, note?: string | null) {
  if (!(amount > 0)) throw new Error('ยอดคืนต้องมากกว่า 0')
  check(await vexDb().from('trip_payments').insert({
    registration_id: registrationId, kind: 'refund', amount, status: 'confirmed',
    note: txt(note), created_by_name: adminName, reviewed_by: adminName, reviewed_at: new Date().toISOString(),
  }))
}

// ---- branch money -----------------------------------------------------------
// Each branch has its own bank account (Settings → การชำระเงิน = public.branch_payment_settings).
// A family's branch = branch of its kids' VEX team (only team members can register).

export interface TripPayTo { branchId: string; branchName: string; accounts: { bankName: string; accountName: string; accountNumber: string }[] }

async function branchNames(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map()
  const { data } = await (createServiceClient() as any).from('branches').select('id, name').in('id', ids)
  return new Map((data || []).map((b: any) => [b.id, b.name]))
}

export interface TripKidTeam { teamId: string; teamNumber: string; teamName: string; level: string; branchId: string | null }

/**
 * Kids who may go on this trip = on a VEX team of the trip's season whose level is one the trip
 * is for (owner 2026-12-08: no team → no form; a team number is valid for one season only).
 * Returns studentId → their team.
 */
async function tripKidTeams(cfg: Pick<Trip, 'season' | 'levels'>, studentIds: string[]): Promise<Map<string, TripKidTeam>> {
  const out = new Map<string, TripKidTeam>()
  if (!studentIds.length) return out
  const rows = (check(await vexDb()
    .from('kids')
    .select('student_id, teams!inner(id, team_number, name, level, branch_id, season)')
    .in('student_id', studentIds)
    .eq('teams.season', cfg.season)) || []) as any[]
  for (const r of rows) {
    const t = r.teams
    if (!t || (cfg.levels.length && !cfg.levels.includes(t.level))) continue
    if (!out.has(r.student_id)) out.set(r.student_id, { teamId: t.id, teamNumber: t.team_number, teamName: t.name, level: t.level, branchId: t.branch_id })
  }
  return out
}

async function payToOf(branchId: string | null): Promise<TripPayTo | null> {
  if (!branchId) return null
  const supabase = createServiceClient() as any
  const [{ data: set }, names] = await Promise.all([
    supabase.from('branch_payment_settings').select('bank_accounts').eq('branch_id', branchId).maybeSingle(),
    branchNames([branchId]),
  ])
  const accounts = ((set?.bank_accounts || []) as any[])
    .filter((a) => a?.accountNumber)
    .map((a) => ({ bankName: String(a.bankName || '').trim(), accountName: String(a.accountName || '').trim(), accountNumber: String(a.accountNumber).trim() }))
  return { branchId, branchName: names.get(branchId) || '', accounts }
}

// ---- LIFF (parent) --------------------------------------------------------

/**
 * Who is filling the form: a real parent (LINE) or an admin trying the form (test mode, owner 2026-12-10).
 * Test mode = two sample kids on the first team of the trip's season + level (real team number and branch,
 * so the pay-to account shows), registration keyed by the admin's id and flagged is_test.
 */
export type TripActor = { lineUserId: string } | FormTestActor | TripAdminActor
/** staff editing one family's answer on their behalf (owner 2026-12-10) — no deadline / approval lock */
export interface TripAdminActor { adminForRegistration: string; adminName: string }

export const TRIP_TEST_KIDS = [
  // realistic sample kids (owner 2026-12-10: "ทดสอบ 1" read like nonsense) — admin lists mark the row with a "ทดสอบ" Pill
  { id: '00000000-0000-4000-8000-00000000a001', name: 'เด็กชายภูมิพัฒน์ ใจดี', nickname: 'ภูมิ', birthdate: '2015-05-01' },
  { id: '00000000-0000-4000-8000-00000000a002', name: 'เด็กหญิงพิมพ์ชนก ใจดี', nickname: 'พิมพ์', birthdate: '2017-08-15' },
]

interface TripFamily {
  parentId: string
  name: string
  phone: string
  actorName: string
  lineId: string | null
  isTest: boolean
  /** staff editing for the family: past the deadline and after approval too */
  isAdmin: boolean
  /** eligible kids only, each with their team */
  kids: { id: string; name: string; nickname: string | null; birthdate: string | null; team: TripKidTeam }[]
}

async function familyOf(actor: TripActor, cfg: Pick<Trip, 'season' | 'levels'>): Promise<TripFamily> {
  if ('adminForRegistration' in actor) {
    const reg = check(await vexDb().from('trip_registrations').select('parent_id, is_test').eq('id', actor.adminForRegistration).maybeSingle()) as any
    if (!reg) throw Object.assign(new Error('ไม่พบรายการลงทะเบียนนี้'), { status: 404 })
    const as = `แอดมิน ${actor.adminName}`
    if (reg.is_test) return { ...(await familyOf({ testAdminId: reg.parent_id, adminName: actor.adminName }, cfg)), actorName: as, isAdmin: true }
    const { data: parent } = await (createServiceClient() as any).from('parents').select('id, display_name, line_display_name, phone').eq('id', reg.parent_id).maybeSingle()
    if (!parent) throw Object.assign(new Error('ไม่พบข้อมูลผู้ปกครองของรายการนี้'), { status: 404 })
    return realFamily(parent, cfg, as, null, true)
  }
  if ('testAdminId' in actor) {
    const teams = (check(await vexDb().from('teams').select('id, team_number, name, level, branch_id').eq('season', cfg.season).order('team_number')) || []) as any[]
    const t = teams.find((x) => !cfg.levels.length || cfg.levels.includes(x.level))
    const team: TripKidTeam = t
      ? { teamId: t.id, teamNumber: t.team_number, teamName: t.name, level: t.level, branchId: t.branch_id }
      : { teamId: '', teamNumber: 'TEST', teamName: 'ทีมทดสอบ', level: cfg.levels[0] || '', branchId: null }
    return {
      parentId: actor.testAdminId,
      name: 'สมศรี ใจดี',
      phone: '0812345678',
      actorName: `ทดสอบ ${actor.adminName}`,
      lineId: null,
      isTest: true,
      isAdmin: false,
      kids: TRIP_TEST_KIDS.map((k) => ({ ...k, team })),
    }
  }
  const supabase = createServiceClient() as any
  const viewer = await getViewerContext(supabase, actor.lineUserId)
  if (!viewer) throw Object.assign(new Error('บัญชี LINE นี้ยังไม่ได้ลงทะเบียนกับ CodeLab'), { status: 403 })
  return realFamily(viewer.parent, cfg, viewer.actorName, actor.lineUserId, false)
}

async function realFamily(parent: { id: string; display_name?: string | null; line_display_name?: string | null; phone?: string | null }, cfg: Pick<Trip, 'season' | 'levels'>, actorName: string, lineId: string | null, isAdmin: boolean): Promise<TripFamily> {
  const { data: students } = await (createServiceClient() as any)
    .from('students')
    .select('id, name, nickname, birthdate')
    .eq('parent_id', parent.id)
    .eq('is_active', true)
  const all = (students || []) as any[]
  const teams = await tripKidTeams(cfg, all.map((s) => s.id))
  return {
    parentId: parent.id,
    name: parent.display_name || parent.line_display_name || '',
    phone: parent.phone || '',
    actorName,
    lineId,
    isTest: false,
    isAdmin,
    kids: all.filter((s) => teams.has(s.id)).map((s) => ({ id: s.id, name: s.name, nickname: s.nickname, birthdate: s.birthdate || null, team: teams.get(s.id)! })),
  }
}

async function loadMyRegistration(tripId: string, parentId: string, isTest: boolean) {
  const db = vexDb()
  const reg = check(await db.from('trip_registrations').select('*').eq('trip_id', tripId).eq('parent_id', parentId).eq('is_test', isTest).maybeSingle()) as any
  if (!reg) return null
  const [trav, pays] = await Promise.all([
    db.from('trip_travelers').select('*').eq('registration_id', reg.id).order('sort_order'),
    db.from('trip_payments').select('id, kind, amount, status, transferred_at, note, created_at').eq('registration_id', reg.id).order('created_at'),
  ])
  const travelers = (check(trav as any) || []) as any[]
  const payments = (check(pays as any) || []) as any[]
  return {
    ...reg,
    total_amount: num(reg.total_amount),
    travelers,
    payments: payments.map((p) => ({ ...p, amount: num(p.amount) })),
  }
}

export async function getTripForParent(actor: TripActor, tripId: string) {
  const cfg = await loadTripConfig(tripId)
  if (!cfg) throw Object.assign(new Error('ไม่พบทริปนี้ (ลิงก์อาจไม่ถูกต้อง)'), { status: 404 })
  const fam = await familyOf(actor, cfg)
  if (!fam.kids.length) {
    throw Object.assign(new Error(`ลูกของคุณยังไม่มีชื่อในทีม VEX ที่ไปแข่งรายการนี้ (ซีซั่น ${cfg.season}) — ติดต่อแอดมินเพื่อเพิ่มชื่อเข้าทีมก่อนนะคะ`), { status: 403 })
  }
  const registration = await loadMyRegistration(tripId, fam.parentId, fam.isTest)
  // payment opens only after staff approved the answer (owner 2026-12-10)
  const approved = registration?.status === 'submitted' && !!registration.approved_at
  const payTo = approved ? await payToOf(registration?.branch_id || fam.kids[0].team.branchId) : null
  return {
    payTo,
    trip: cfg,
    approved,
    /** staff editing for the family (admin edit page) */
    asAdmin: fam.isAdmin,
    editable: fam.isAdmin || (tripIsEditable(cfg) && !approved),
    test: fam.isTest,
    // test mode with nothing saved yet: a whole sample answer so the admin only presses ถัดไป (owner 2026-12-10)
    draft: fam.isTest && !fam.isAdmin && registration?.status !== 'submitted' ? testDraft(cfg, fam) : null,
    family: {
      name: fam.name,
      phone: fam.phone,
      students: fam.kids.map((s) => ({ id: s.id, name: s.name, nickname: s.nickname, birthdate: s.birthdate, teamNumber: s.team.teamNumber, teamName: s.team.teamName })),
    },
    registration,
    balance: registration ? tripBalance(registration.total_amount, registration.payments) : null,
  }
}

/** Sample answer for admin test mode — every step filled with the trip's first options. Never saved by itself. */
function testDraft(cfg: TripConfig, fam: TripFamily) {
  const start = cfg.date_start || bangkokToday()
  const end = cfg.date_end || start
  const from = addDaysYmd(start, -1)
  const to = addDaysYmd(end, 1)
  const hotel = cfg.hotels.find((h) => h.roomTypes.length > 0) || null
  const arr = cfg.transfers.find((t) => t.direction === 'arrival' && (!t.hotel_guests_only || hotel)) || null
  const dep = cfg.transfers.find((t) => t.direction === 'departure' && (!t.hotel_guests_only || hotel)) || null
  const passport = (name: string, no: string, birth: string, kind: 'kid' | 'adult', student_id: string | null = null) => ({
    kind, student_id, passport_name: name, passport_number: no, passport_expiry: '2031-06-30', birth_date: birth, tall: true, diet: null,
  })
  const kids = fam.kids.map((k, i) => passport(['PHUMIPAT JAIDEE', 'PIMCHANOK JAIDEE', 'KID SAMPLE'][i] || `KID SAMPLE ${i + 1}`, `AB${1234567 + i}`, k.birthdate || '2015-01-01', 'kid', k.id))
  const travelers = [...kids, passport('SOMSRI JAIDEE', 'AC7654321', '1985-03-12', 'adult')]
  return {
    id: 'draft', status: 'submitted' as const, parent_accompanies: true,
    contact_name: fam.name, contact_phone: fam.phone,
    travel_from: from, travel_to: to,
    hotel_id: hotel?.id || null,
    room_picks: hotel?.roomTypes[0] ? [{ room_type_id: hotel.roomTypes[0].id, qty: 1, extra_beds: 0 }] : [],
    check_in: hotel ? from : null, check_out: hotel ? to : null,
    breakfast_extra: true, dinner_dates: [], dinner_qty: 0,
    arrival_transfer_id: arr?.id || null, arrival_flight: arr ? (arr.ticket_kind === 'train' ? 'G7001' : 'FD574') : null, arrival_at: arr ? `${from}T10:30` : null,
    departure_transfer_id: dep?.id || null, departure_flight: dep ? (dep.ticket_kind === 'train' ? 'G7002' : 'FD575') : null, departure_at: dep ? `${to}T15:45` : null,
    item_picks: cfg.items.filter((i) => !i.required).map((i) => ({ item_id: i.id, dates: [...i.dates], qty: travelers.length })),
    terms_accepted_at: new Date().toISOString(), note: 'ทดสอบ — กรอกอัตโนมัติ',
    travelers,
  }
}

function validateTravelers(input: TripRegistrationInput, studentIds: Set<string>) {
  const travelers = (input.travelers || []).filter(Boolean)
  const kids = travelers.filter((t) => t.kind === 'kid')
  if (kids.length === 0) throw new Error('กรุณาเลือกนักเรียนที่จะเดินทางอย่างน้อย 1 คน')
  const seen = new Set<string>()
  for (const k of kids) {
    if (!k.student_id || !studentIds.has(k.student_id)) throw new Error('นักเรียนไม่ถูกต้อง')
    if (seen.has(k.student_id)) throw new Error('เลือกนักเรียนซ้ำ')
    seen.add(k.student_id)
  }
  if (input.parent_accompanies && !travelers.some((t) => t.kind === 'adult')) {
    throw new Error('กรุณากรอกข้อมูลผู้ปกครองที่เดินทางไปด้วย')
  }
  const list = input.parent_accompanies ? travelers : kids
  if (list.length > 15) throw new Error('ผู้เดินทางมากเกินไป')
  for (const t of list) {
    if (!txt(t.passport_name) || !txt(t.passport_number) || !ymd(t.passport_expiry) || !ymd(t.birth_date)) {
      throw new Error('กรุณากรอกข้อมูลพาสปอร์ตให้ครบทุกคน')
    }
  }
  return list
}

/** Clean the parent's picks against this trip's options (never trust ids from the client). */
function cleanPicks(cfg: TripConfig, input: TripRegistrationInput, people: number) {
  const family = !!input.parent_accompanies
  const travel_from = ymd(input.travel_from)
  const travel_to = ymd(input.travel_to)
  if (family && (!travel_from || !travel_to || travel_to < travel_from)) throw new Error('กรุณาเลือกวันเดินทางไป – กลับ')

  const hotel = family && input.hotel_id ? cfg.hotels.find((h) => h.id === input.hotel_id) || null : null
  const room_picks = hotel
    ? (input.room_picks || [])
      .map((p) => {
        const room = hotel.roomTypes.find((r) => r.id === p?.room_type_id)
        const qty = Math.max(0, Math.min(10, Math.round(num(p?.qty))))
        if (!room || qty === 0) return null
        return { room_type_id: room.id, qty, extra_beds: room.extra_bed_allowed ? Math.max(0, Math.min(qty, Math.round(num(p?.extra_beds)))) : 0 }
      })
      .filter((p): p is { room_type_id: string; qty: number; extra_beds: number } => !!p)
    : []
  // no room types = the hotel is booked by the parents themselves (official link): nothing to pick
  if (hotel && hotel.roomTypes.length > 0 && room_picks.length === 0) throw new Error('กรุณาเลือกห้องพักอย่างน้อย 1 ห้อง')
  const check_in = hotel ? ymd(input.check_in) : null
  const check_out = hotel ? ymd(input.check_out) : null
  if (hotel && (!check_in || !check_out || check_out <= check_in)) throw new Error('กรุณาเลือกวันเข้าพัก – วันออกจากโรงแรม')
  const nights = nightDates(check_in, check_out)
  const dinner_dates = hotel && hotel.dinner_price != null ? dateList(input.dinner_dates).filter((d) => nights.includes(d)) : []
  const dinner_qty = dinner_dates.length ? Math.max(0, Math.min(people, Math.round(num(input.dinner_qty)))) : 0

  const transfer = (id: string | null | undefined, dir: 'arrival' | 'departure') => {
    if (!family || !id) return null
    const t = cfg.transfers.find((x) => x.id === id && x.direction === dir)
    if (!t) return null
    if (t.hotel_guests_only && !hotel) throw new Error(`${t.city} ใช้ได้เฉพาะผู้ที่พักโรงแรมของผู้จัด`)
    return t
  }
  const arr = transfer(input.arrival_transfer_id, 'arrival')
  const dep = transfer(input.departure_transfer_id, 'departure')
  const ticketWord = (t: TripTransfer) => (t.ticket_kind === 'train' ? 'ขบวนรถไฟ' : 'เที่ยวบิน')
  if (arr && (!txt(input.arrival_flight) || !txt(input.arrival_at))) throw new Error(`กรุณากรอก${ticketWord(arr)}และเวลาถึง (ขาไป)`)
  if (dep && (!txt(input.departure_flight) || !txt(input.departure_at))) throw new Error(`กรุณากรอก${ticketWord(dep)}และเวลาออก (ขากลับ)`)

  const item_picks = (input.item_picks || [])
    .map((p) => {
      const item = cfg.items.find((i) => i.id === p?.item_id && !i.required)
      if (!item) return null
      const dates = item.dates.length ? dateList(p.dates).filter((d) => item.dates.includes(d)) : []
      const qty = Math.max(0, Math.min(30, Math.round(num(p.qty))))
      if (qty === 0 || (item.dates.length && dates.length === 0)) return null
      return { item_id: item.id, dates, qty }
    })
    .filter((p): p is { item_id: string; dates: string[]; qty: number } => !!p)

  if (cfg.refund_terms?.trim() && !input.terms_accepted) throw new Error('กรุณาติ๊กรับทราบเงื่อนไขการยกเลิกและคืนเงิน')

  return {
    travel_from: family ? travel_from : null, travel_to: family ? travel_to : null,
    hotel_id: hotel?.id || null, room_picks, check_in, check_out,
    breakfast_extra: input.breakfast_extra !== false,
    dinner_dates, dinner_qty,
    arrival_transfer_id: arr?.id || null, arrival_flight: arr ? txt(input.arrival_flight, 40)!.toUpperCase() : null, arrival_at: arr ? txt(input.arrival_at, 20) : null,
    departure_transfer_id: dep?.id || null, departure_flight: dep ? txt(input.departure_flight, 40)!.toUpperCase() : null, departure_at: dep ? txt(input.departure_at, 20) : null,
    item_picks,
  }
}

/** Price a stored/clean registration with the trip's current config. */
function priceRegistration(cfg: TripConfig, reg: any, travelers: { kind: any; tall?: boolean | null }[]) {
  return priceTrip(cfg, { ...reg, travelers }, (v) => formatMoney(v, cfg.currency))
}

export async function saveTripRegistration(actor: TripActor, tripId: string, input: TripRegistrationInput) {
  const cfg = await loadTripConfig(tripId)
  if (!cfg) throw new Error('ไม่พบทริปนี้')
  const fam = await familyOf(actor, cfg)
  // test mode may try the form after the deadline too (admins check the locked view separately)
  if (!fam.isTest && !fam.isAdmin && !tripIsEditable(cfg)) throw new Error('เลยกำหนดแก้ไขแล้ว ติดต่อแอดมินหากต้องการเปลี่ยนแปลง')
  const teams = new Map(fam.kids.map((k) => [k.id, k.team]))
  const travelers = validateTravelers(input, new Set(teams.keys())).map((t) => ({
    ...t, tall: t.kind === 'adult' ? true : t.tall !== false, diet: txt(t.diet, 200),
  }))
  const picks = cleanPicks(cfg, input, travelers.length)

  const db = vexDb()
  const existing = check(await db.from('trip_registrations').select('adjustments, terms_accepted_at, approved_at, status').eq('trip_id', tripId).eq('parent_id', fam.parentId).eq('is_test', fam.isTest).maybeSingle()) as any
  if (existing?.approved_at && existing.status === 'submitted' && !fam.isAdmin) throw new Error('ทีมงานยืนยันรายการนี้แล้ว หากต้องการแก้ไขกรุณาติดต่อแอดมิน')
  const adjustments = (existing?.adjustments || []) as TripAdjustment[]
  const priced = priceRegistration(cfg, { parent_accompanies: !!input.parent_accompanies, ...picks, adjustments }, travelers)

  const row = {
    trip_id: tripId,
    parent_id: fam.parentId,
    is_test: fam.isTest,
    branch_id: teams.get(travelers.find((t) => t.kind === 'kid')!.student_id!)!.branchId,
    parent_accompanies: !!input.parent_accompanies,
    contact_name: txt(input.contact_name, 200),
    contact_phone: txt(input.contact_phone, 40),
    ...picks,
    note: txt(input.note, 1000),
    total_amount: priced.total,
    price_lines: priced.lines,
    terms_accepted_at: cfg.refund_terms?.trim() ? existing?.terms_accepted_at || new Date().toISOString() : null,
    status: 'submitted',
    updated_by_name: fam.actorName,
    updated_by_line_id: fam.lineId,
    updated_at: new Date().toISOString(),
  }
  const saved = check(await db.from('trip_registrations').upsert(row, { onConflict: 'trip_id,parent_id' }).select('id').single()) as { id: string }

  // keep the admin's room notes for travellers who are still on the list (match by passport number)
  const oldTrav = (check(await db.from('trip_travelers').select('passport_number, room_note').eq('registration_id', saved.id)) || []) as any[]
  const roomNote = new Map(oldTrav.filter((t) => t.room_note).map((t) => [t.passport_number, t.room_note]))
  check(await db.from('trip_travelers').delete().eq('registration_id', saved.id))
  check(await db.from('trip_travelers').insert(travelers.map((t, i) => {
    const passport_number = txt(t.passport_number, 40)!.toUpperCase()
    return {
      registration_id: saved.id,
      kind: t.kind,
      student_id: t.kind === 'kid' ? t.student_id : null,
      team_id: t.kind === 'kid' ? teams.get(t.student_id!)!.teamId || null : null,
      passport_name: txt(t.passport_name, 200)!.toUpperCase(),
      passport_number,
      passport_expiry: t.passport_expiry,
      birth_date: t.birth_date,
      tall: t.tall,
      diet: t.diet,
      room_note: roomNote.get(passport_number) || null,
      sort_order: i,
    }
  })))
  return getTripForParent(actor, tripId)
}

/** Re-price every live registration with the trip's current prices (after the admin edits the config). */
export async function repriceTrip(tripId: string) {
  const cfg = await loadTripConfig(tripId)
  if (!cfg) return
  const db = vexDb()
  const regs = (check(await db.from('trip_registrations').select('*').eq('trip_id', tripId).eq('status', 'submitted')) || []) as any[]
  if (!regs.length) return
  const trav = (check(await db.from('trip_travelers').select('registration_id, kind, tall').in('registration_id', regs.map((r) => r.id))) || []) as any[]
  for (const r of regs) {
    const priced = priceRegistration(cfg, r, trav.filter((t) => t.registration_id === r.id))
    if (priced.total !== num(r.total_amount) || JSON.stringify(priced.lines) !== JSON.stringify(r.price_lines)) {
      check(await db.from('trip_registrations').update({ total_amount: priced.total, price_lines: priced.lines }).eq('id', r.id))
    }
  }
}

/**
 * Admin edits on one registration: money adjustments (who pays for a shared room, discounts …),
 * an internal note, and per-traveller room notes ("นอนห้องครู 302"). Total is re-priced.
 */
export async function updateRegistrationAdmin(registrationId: string, body: { adjustments?: TripAdjustment[]; admin_note?: string | null; roomNotes?: Record<string, string | null> }, adminName: string) {
  const db = vexDb()
  const reg = check(await db.from('trip_registrations').select('*').eq('id', registrationId).maybeSingle()) as any
  if (!reg) throw new Error('ไม่พบรายการ')
  const patch: any = { updated_at: new Date().toISOString(), updated_by_name: `แอดมิน ${adminName}` }
  if (Array.isArray(body.adjustments)) {
    patch.adjustments = body.adjustments
      .map((a) => ({ label: txt(a?.label, 200) || 'ปรับยอดโดยทีมงาน', amount: Math.round(num(a?.amount)) }))
      .filter((a) => a.amount !== 0)
      .slice(0, 20)
  }
  if (body.admin_note !== undefined) patch.admin_note = txt(body.admin_note, 2000)
  if (body.roomNotes) {
    for (const [travelerId, note] of Object.entries(body.roomNotes)) {
      check(await db.from('trip_travelers').update({ room_note: txt(note, 200) }).eq('id', travelerId).eq('registration_id', registrationId))
    }
  }
  if (patch.adjustments) {
    const cfg = await loadTripConfig(reg.trip_id)
    const trav = (check(await db.from('trip_travelers').select('kind, tall').eq('registration_id', registrationId)) || []) as any[]
    if (cfg && reg.status === 'submitted') {
      const priced = priceRegistration(cfg, { ...reg, adjustments: patch.adjustments }, trav)
      patch.total_amount = priced.total
      patch.price_lines = priced.lines
    }
  }
  check(await db.from('trip_registrations').update(patch).eq('id', registrationId))
}

export async function cancelTripRegistration(actor: TripActor, tripId: string) {
  const cfg = await loadTripConfig(tripId)
  if (!cfg) throw new Error('ไม่พบทริปนี้')
  const fam = await familyOf(actor, cfg)
  if (!fam.isTest && !fam.isAdmin && !tripIsEditable(cfg)) throw new Error('เลยกำหนดแก้ไขแล้ว ติดต่อแอดมิน')
  const cur = await loadMyRegistration(tripId, fam.parentId, fam.isTest)
  if (cur?.approved_at && !fam.isAdmin) throw new Error('ทีมงานยืนยันรายการนี้แล้ว หากต้องการยกเลิกกรุณาติดต่อแอดมิน')
  check(await vexDb().from('trip_registrations').update({
    approved_at: null, approved_by_name: null,
    status: 'cancelled', total_amount: 0, updated_by_name: fam.actorName, updated_by_line_id: fam.lineId, updated_at: new Date().toISOString(),
  }).eq('trip_id', tripId).eq('parent_id', fam.parentId).eq('is_test', fam.isTest))
  return getTripForParent(actor, tripId)
}

/** Remove every test registration of a trip (payments/travellers cascade; slip files removed too). */
export async function clearTripTestData(tripId: string) {
  const db = vexDb()
  const regs = (check(await db.from('trip_registrations').select('id').eq('trip_id', tripId).eq('is_test', true)) || []) as any[]
  if (!regs.length) return 0
  const pays = (check(await db.from('trip_payments').select('slip_path').in('registration_id', regs.map((r) => r.id))) || []) as any[]
  const paths = pays.map((p) => p.slip_path).filter(Boolean)
  if (paths.length) await (createServiceClient() as any).storage.from(TRIP_SLIP_BUCKET).remove(paths)
  check(await db.from('trip_registrations').delete().eq('trip_id', tripId).eq('is_test', true))
  return regs.length
}

/** Parent sends a transfer slip (JPEG data URL, resized client-side). Allowed after the deadline too. */
export async function addTripSlip(actor: TripActor, tripId: string, input: { amount: number; transferredAt?: string | null; image: string }) {
  const cfg = await loadTripConfig(tripId)
  if (!cfg) throw new Error('ไม่พบทริปนี้')
  const fam = await familyOf(actor, cfg)
  const reg = await loadMyRegistration(tripId, fam.parentId, fam.isTest)
  if (!reg || reg.status !== 'submitted') throw new Error('กรุณาส่งฟอร์มลงทะเบียนก่อนแจ้งโอน')
  if (!reg.approved_at) throw new Error('รอทีมงานตรวจสอบรายการก่อน แล้วจึงแจ้งโอนได้')
  const amount = num(input.amount)
  if (!(amount > 0)) throw new Error('กรุณากรอกยอดที่โอน')
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(input.image || '')
  if (!m) throw new Error('กรุณาแนบรูปสลิป')
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length > 5 * 1024 * 1024) throw new Error('รูปสลิปต้องไม่เกิน 5MB')

  const supabase = createServiceClient() as any
  const path = `${tripId}/${reg.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`
  const up = await supabase.storage.from(TRIP_SLIP_BUCKET).upload(path, buf, { contentType: `image/${m[1]}` })
  if (up.error) throw new Error('อัปโหลดสลิปไม่สำเร็จ')

  check(await vexDb().from('trip_payments').insert({
    registration_id: reg.id, kind: 'payment', amount, slip_path: path,
    transferred_at: txt(input.transferredAt, 20), status: 'pending', created_by_name: fam.actorName,
  }))
  return getTripForParent(actor, tripId)
}

/**
 * Staff approve (or take back) a family's answer. Approve = payment opens on the same link and the
 * parent can no longer edit; the family gets a LINE message with the amount and the link (real rows only).
 */
export async function approveTripRegistration(registrationId: string, approve: boolean, adminName: string) {
  const db = vexDb()
  const reg = check(await db.from('trip_registrations').select('id, trip_id, parent_id, is_test, status, total_amount, approved_at').eq('id', registrationId).maybeSingle()) as any
  if (!reg) throw new Error('ไม่พบรายการ')
  if (reg.status !== 'submitted') throw new Error('รายการนี้ถูกยกเลิกแล้ว')
  check(await db.from('trip_registrations').update(approve
    ? { approved_at: new Date().toISOString(), approved_by_name: adminName }
    : { approved_at: null, approved_by_name: null }).eq('id', registrationId))
  if (!approve || reg.approved_at || reg.is_test) return
  try {
    const cfg = await loadTripConfig(reg.trip_id)
    const { data: parent } = await (createServiceClient() as any).from('parents').select('line_user_id').eq('id', reg.parent_id).maybeSingle()
    const ids = await getParentLineIds(reg.parent_id, parent?.line_user_id || null)
    if (!ids.length || !cfg) return
    await enqueueLineText(ids, [
      `✅ ทีมงานตรวจรายการลงทะเบียน ${cfg.name} แล้ว`,
      `ยอดที่ต้องชำระ ${formatBaht(num(reg.total_amount))}`,
      'เปิดลิงก์เดิมเพื่อดูเลขบัญชีและแนบสลิปการโอน',
      `${PUBLIC_APP_ORIGIN}/e/${await getOrCreateTripShortLink(reg.trip_id)}`,
    ].join('\n'))
  } catch (e) {
    console.error('[trip approve] LINE notify failed', e) // approval itself already saved
  }
}
