// lib/vex/trips.ts
// Server data layer for VEX overseas trips (vex.trips + children). Service role only.
//   Admin: listTrips / getTripAdmin / createTrip / updateTrip / deleteTrip / reviewPayment / addRefund / pendingSlipCount
//   LIFF : getTripForParent / saveTripRegistration / cancelTripRegistration / addTripSlip
// Money rules live in lib/vex/trip-pricing.ts — never re-derive totals here.

import { createServiceClient } from '@/lib/supabase/server'
import { vexDb } from '@/lib/vex/supabase'
import { getViewerContext } from '@/lib/supabase/services/liff-data'
import { priceTrip, tripBalance, type TripPriceConfig } from '@/lib/vex/trip-pricing'
import { LEVELS } from '@/lib/vex/types'

export const TRIP_SLIP_BUCKET = 'vex-trip-slips'

import type { Trip, TripConfig, TripHotel, TripRoomType, TripTransfer, TripRegistrationInput } from '@/lib/vex/trip-types'
export type * from '@/lib/vex/trip-types'

const num = (v: unknown) => Number(v) || 0
const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
const txt = (v: unknown, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

function check<T>(res: { data: T; error: any }): T {
  if (res.error) throw new Error(res.error.message || 'database error')
  return res.data
}

// ---- config ---------------------------------------------------------------

export async function loadTripConfig(tripId: string): Promise<TripConfig | null> {
  const db = vexDb()
  const trip = check(await db.from('trips').select('*').eq('id', tripId).maybeSingle()) as Trip | null
  if (!trip) return null
  const [hotels, transfers] = await Promise.all([
    db.from('trip_hotels').select('*').eq('trip_id', tripId).order('sort_order'),
    db.from('trip_transfers').select('*').eq('trip_id', tripId).order('sort_order'),
  ])
  const hotelRows = (check(hotels) || []) as TripHotel[]
  const hotelIds = hotelRows.map((h) => h.id)
  const rooms = hotelIds.length
    ? ((check(await db.from('trip_room_types').select('*').in('hotel_id', hotelIds).order('sort_order')) || []) as TripRoomType[])
    : []
  return {
    ...trip,
    coach_fee_per_kid: num(trip.coach_fee_per_kid),
    meal_count: num(trip.meal_count),
    meal_price: num(trip.meal_price),
    hotels: hotelRows.map((h) => ({ ...h, roomTypes: rooms.filter((r) => r.hotel_id === h.id).map((r) => ({ ...r, price_per_night: num(r.price_per_night) })) })),
    transfers: ((check(transfers) || []) as TripTransfer[]).map((t) => ({ ...t, price: num(t.price) })),
  }
}

export function priceConfigOf(cfg: TripConfig): TripPriceConfig {
  return {
    coach_fee_per_kid: cfg.coach_fee_per_kid,
    meal_count: cfg.meal_count,
    meal_price: cfg.meal_price,
    roomTypes: cfg.hotels.flatMap((h) => h.roomTypes),
    transfers: cfg.transfers,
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
  const regs = (check(await db.from('trip_registrations').select('id, trip_id, status, total_amount').in('trip_id', trips.map((t) => t.id))) || []) as any[]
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

/** VEX seasons, newest first — trip form picks one (a team number is valid for one season). */
export async function listSeasons(): Promise<{ code: string; name: string; starts_on: string; worlds_end: string | null; current: boolean }[]> {
  const db = vexDb()
  const [{ data: cur }, rows] = await Promise.all([
    db.rpc('current_season'),
    db.from('seasons').select('code, name, starts_on, worlds_end').order('starts_on', { ascending: false }),
  ])
  return ((check(rows) || []) as any[]).map((r) => ({ ...r, current: r.code === cur }))
}

export async function pendingSlipCount(): Promise<number> {
  const { count } = await vexDb().from('trip_payments').select('id', { count: 'exact', head: true }).eq('status', 'pending')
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
  const studentById = new Map<string, any>((students || []).map((s: any) => [s.id, s]))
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
      familyName: p?.display_name || p?.line_display_name || r.contact_name || 'ผู้ปกครอง',
      familyPhone: r.contact_phone || p?.phone || null,
      branchName: r.branch_id ? branchName.get(r.branch_id) || null : null,
      travelers: trav,
      payments: pays,
      balance: tripBalance(num(r.total_amount), pays),
    }
  })
  return { trip: cfg, registrations }
}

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
    meal_count: Math.max(0, Math.round(num(body.meal_count))),
    meal_price: num(body.meal_price),
  }
}

export async function createTrip(body: any): Promise<string> {
  const row = check(await vexDb().from('trips').insert(tripRow(body)).select('id').single()) as { id: string }
  await saveTripChildren(row.id, body)
  return row.id
}

export async function updateTrip(tripId: string, body: any) {
  check(await vexDb().from('trips').update({ ...tripRow(body), updated_at: new Date().toISOString() }).eq('id', tripId))
  await saveTripChildren(tripId, body)
}

export async function deleteTrip(tripId: string) {
  check(await vexDb().from('trips').delete().eq('id', tripId))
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
      const row = { trip_id: tripId, name: txt(h.name, 200) || 'โรงแรม', note: txt(h.note, 1000), sort_order: i }
      let hotelId: string = h.id && existing.includes(h.id) ? h.id : ''
      if (hotelId) check(await db.from('trip_hotels').update(row).eq('id', hotelId))
      else hotelId = (check(await db.from('trip_hotels').insert(row).select('id').single()) as any).id
      keep.push(hotelId)

      const existingRooms = ((check(await db.from('trip_room_types').select('id').eq('hotel_id', hotelId)) || []) as any[]).map((r) => r.id)
      const keepRooms: string[] = []
      for (const [j, r] of ((h.roomTypes || []) as any[]).entries()) {
        const rrow = { hotel_id: hotelId, name: txt(r.name, 120) || 'ห้อง', capacity: r.capacity ? Math.round(num(r.capacity)) : null, price_per_night: num(r.price_per_night), sort_order: j }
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
      }
      if (t.id && existing.includes(t.id)) { check(await db.from('trip_transfers').update(row).eq('id', t.id)); keep.push(t.id) }
      else keep.push((check(await db.from('trip_transfers').insert(row).select('id').single()) as any).id)
    }
    const drop = existing.filter((id) => !keep.includes(id))
    if (drop.length) check(await db.from('trip_transfers').delete().in('id', drop))
  }
}

export async function reviewPayment(paymentId: string, status: 'confirmed' | 'rejected' | 'pending', adminName: string, note?: string | null) {
  check(await vexDb().from('trip_payments').update({
    status,
    note: note ?? undefined,
    reviewed_by: status === 'pending' ? null : adminName,
    reviewed_at: status === 'pending' ? null : new Date().toISOString(),
  }).eq('id', paymentId))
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

async function resolveFamily(lineUserId: string) {
  const supabase = createServiceClient() as any
  const viewer = await getViewerContext(supabase, lineUserId)
  if (!viewer) throw Object.assign(new Error('บัญชี LINE นี้ยังไม่ได้ลงทะเบียนกับ CodeLab'), { status: 403 })
  const { data: students } = await supabase
    .from('students')
    .select('id, name, nickname, birthdate')
    .eq('parent_id', viewer.parent.id)
    .eq('is_active', true)
  return { viewer, students: (students || []) as any[] }
}

async function loadMyRegistration(tripId: string, parentId: string) {
  const db = vexDb()
  const reg = check(await db.from('trip_registrations').select('*').eq('trip_id', tripId).eq('parent_id', parentId).maybeSingle()) as any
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

export async function getTripForParent(lineUserId: string, tripId: string) {
  const cfg = await loadTripConfig(tripId)
  if (!cfg) throw Object.assign(new Error('ไม่พบทริปนี้ (ลิงก์อาจไม่ถูกต้อง)'), { status: 404 })
  const { viewer, students: all } = await resolveFamily(lineUserId)
  const teams = await tripKidTeams(cfg, all.map((s) => s.id))
  const students = all.filter((s) => teams.has(s.id))
  if (!students.length) {
    throw Object.assign(new Error(`ลูกของคุณยังไม่มีชื่อในทีม VEX ที่ไปแข่งรายการนี้ (ซีซั่น ${cfg.season}) — ติดต่อแอดมินเพื่อเพิ่มชื่อเข้าทีมก่อนนะคะ`), { status: 403 })
  }
  const registration = await loadMyRegistration(tripId, viewer.parent.id)
  const payTo = await payToOf(registration?.branch_id || teams.get(students[0].id)!.branchId)
  return {
    payTo,
    trip: cfg,
    editable: tripIsEditable(cfg),
    family: {
      name: viewer.parent.display_name || viewer.parent.line_display_name || '',
      phone: viewer.parent.phone || '',
      students: students.map((s) => {
        const t = teams.get(s.id)!
        return { id: s.id, name: s.name, nickname: s.nickname, birthdate: s.birthdate || null, teamNumber: t.teamNumber, teamName: t.teamName }
      }),
    },
    registration,
    balance: registration ? tripBalance(registration.total_amount, registration.payments) : null,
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
  for (const t of travelers) {
    if (!txt(t.passport_name) || !txt(t.passport_number) || !ymd(t.passport_expiry) || !ymd(t.birth_date)) {
      throw new Error('กรุณากรอกข้อมูลพาสปอร์ตให้ครบทุกคน')
    }
  }
  return input.parent_accompanies ? travelers : kids
}

export async function saveTripRegistration(lineUserId: string, tripId: string, input: TripRegistrationInput) {
  const cfg = await loadTripConfig(tripId)
  if (!cfg) throw new Error('ไม่พบทริปนี้')
  if (!tripIsEditable(cfg)) throw new Error('เลยกำหนดแก้ไขแล้ว ติดต่อแอดมินหากต้องการเปลี่ยนแปลง')
  const { viewer, students } = await resolveFamily(lineUserId)
  const teams = await tripKidTeams(cfg, students.map((s) => s.id))
  const travelers = validateTravelers(input, new Set(teams.keys()))

  // options must belong to this trip
  const roomIds = new Set(cfg.hotels.flatMap((h) => h.roomTypes.map((r) => r.id)))
  const arrIds = new Set(cfg.transfers.filter((t) => t.direction === 'arrival').map((t) => t.id))
  const depIds = new Set(cfg.transfers.filter((t) => t.direction === 'departure').map((t) => t.id))
  const room_type_id = input.room_type_id && roomIds.has(input.room_type_id) ? input.room_type_id : null
  const arrival_transfer_id = input.arrival_transfer_id && arrIds.has(input.arrival_transfer_id) ? input.arrival_transfer_id : null
  const departure_transfer_id = input.departure_transfer_id && depIds.has(input.departure_transfer_id) ? input.departure_transfer_id : null
  const rooms = room_type_id ? Math.max(1, Math.min(10, Math.round(num(input.rooms) || 1))) : 0
  const check_in = room_type_id ? ymd(input.check_in) : null
  const check_out = room_type_id ? ymd(input.check_out) : null
  if (room_type_id && (!check_in || !check_out || check_out <= check_in)) throw new Error('กรุณาเลือกวันเข้าพัก-ออกจากโรงแรมให้ถูกต้อง')
  if (arrival_transfer_id && (!txt(input.arrival_flight) || !txt(input.arrival_at))) throw new Error('กรุณากรอกเที่ยวบินและเวลาถึงสำหรับรถรับจากสนามบิน')
  if (departure_transfer_id && (!txt(input.departure_flight) || !txt(input.departure_at))) throw new Error('กรุณากรอกเที่ยวบินและเวลาออกสำหรับรถส่งสนามบิน')

  const { total } = priceTrip(priceConfigOf(cfg), {
    kidCount: travelers.filter((t) => t.kind === 'kid').length,
    want_meals: !!input.want_meals,
    room_type_id, rooms, check_in, check_out, arrival_transfer_id, departure_transfer_id,
  })

  const db = vexDb()
  const row = {
    trip_id: tripId,
    parent_id: viewer.parent.id,
    branch_id: teams.get(travelers.find((t) => t.kind === 'kid')!.student_id!)!.branchId,
    parent_accompanies: !!input.parent_accompanies,
    contact_name: txt(input.contact_name, 200),
    contact_phone: txt(input.contact_phone, 40),
    room_type_id, rooms, check_in, check_out,
    arrival_transfer_id, arrival_flight: arrival_transfer_id ? txt(input.arrival_flight, 40) : null, arrival_at: arrival_transfer_id ? txt(input.arrival_at, 20) : null,
    departure_transfer_id, departure_flight: departure_transfer_id ? txt(input.departure_flight, 40) : null, departure_at: departure_transfer_id ? txt(input.departure_at, 20) : null,
    want_meals: !!input.want_meals,
    note: txt(input.note, 1000),
    total_amount: total,
    status: 'submitted',
    updated_by_name: viewer.actorName,
    updated_by_line_id: lineUserId,
    updated_at: new Date().toISOString(),
  }
  const saved = check(await db.from('trip_registrations').upsert(row, { onConflict: 'trip_id,parent_id' }).select('id').single()) as { id: string }

  check(await db.from('trip_travelers').delete().eq('registration_id', saved.id))
  check(await db.from('trip_travelers').insert(travelers.map((t, i) => ({
    registration_id: saved.id,
    kind: t.kind,
    student_id: t.kind === 'kid' ? t.student_id : null,
    team_id: t.kind === 'kid' ? teams.get(t.student_id!)!.teamId : null,
    passport_name: txt(t.passport_name, 200)!.toUpperCase(),
    passport_number: txt(t.passport_number, 40)!.toUpperCase(),
    passport_expiry: t.passport_expiry,
    birth_date: t.birth_date,
    sort_order: i,
  }))))
  return getTripForParent(lineUserId, tripId)
}

export async function cancelTripRegistration(lineUserId: string, tripId: string) {
  const cfg = await loadTripConfig(tripId)
  if (!cfg) throw new Error('ไม่พบทริปนี้')
  if (!tripIsEditable(cfg)) throw new Error('เลยกำหนดแก้ไขแล้ว ติดต่อแอดมิน')
  const { viewer } = await resolveFamily(lineUserId)
  check(await vexDb().from('trip_registrations').update({
    status: 'cancelled', total_amount: 0, updated_by_name: viewer.actorName, updated_by_line_id: lineUserId, updated_at: new Date().toISOString(),
  }).eq('trip_id', tripId).eq('parent_id', viewer.parent.id))
  return getTripForParent(lineUserId, tripId)
}

/** Parent sends a transfer slip (JPEG data URL, resized client-side). Allowed after the deadline too. */
export async function addTripSlip(lineUserId: string, tripId: string, input: { amount: number; transferredAt?: string | null; image: string }) {
  const { viewer } = await resolveFamily(lineUserId)
  const reg = await loadMyRegistration(tripId, viewer.parent.id)
  if (!reg || reg.status !== 'submitted') throw new Error('กรุณาส่งฟอร์มลงทะเบียนก่อนแจ้งโอน')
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
    transferred_at: txt(input.transferredAt, 20), status: 'pending', created_by_name: viewer.actorName,
  }))
  return getTripForParent(lineUserId, tripId)
}
