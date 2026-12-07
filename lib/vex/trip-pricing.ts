// lib/vex/trip-pricing.ts
// ONE place that turns a trip registration into money — used by the LIFF form (live total)
// and by the server (authoritative snapshot in vex.trip_registrations.total_amount).
// Rules (owner 2026-12-07):
//   coach fee   = fixed per kid
//   meals       = all-or-nothing, kids only: meal_count × meal_price × kids
//   hotel       = price per room per night × rooms × nights
//   transfers   = price per FAMILY (arrival + departure)

export interface TripPriceConfig {
  coach_fee_per_kid: number
  meal_count: number
  meal_price: number
  roomTypes: { id: string; price_per_night: number }[]
  transfers: { id: string; price: number }[]
}

export interface TripPriceInput {
  kidCount: number
  want_meals: boolean
  room_type_id: string | null
  rooms: number
  check_in: string | null
  check_out: string | null
  arrival_transfer_id: string | null
  departure_transfer_id: string | null
}

export interface TripPriceLine {
  key: 'coach' | 'meals' | 'hotel' | 'arrival' | 'departure'
  label: string
  detail: string
  amount: number
}

/** Nights between two 'YYYY-MM-DD' dates (pure date math, no timezone). */
export function tripNights(checkIn: string | null, checkOut: string | null): number {
  if (!checkIn || !checkOut) return 0
  const a = Date.UTC(+checkIn.slice(0, 4), +checkIn.slice(5, 7) - 1, +checkIn.slice(8, 10))
  const b = Date.UTC(+checkOut.slice(0, 4), +checkOut.slice(5, 7) - 1, +checkOut.slice(8, 10))
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

const n = (v: unknown) => Number(v) || 0

export function priceTrip(cfg: TripPriceConfig, input: TripPriceInput): { lines: TripPriceLine[]; total: number } {
  const lines: TripPriceLine[] = []
  const kids = Math.max(0, input.kidCount)

  if (kids > 0 && n(cfg.coach_fee_per_kid) > 0) {
    lines.push({ key: 'coach', label: 'ค่าครูผู้ดูแล', detail: `${kids} คน × ${n(cfg.coach_fee_per_kid).toLocaleString('th-TH')}`, amount: kids * n(cfg.coach_fee_per_kid) })
  }

  if (input.want_meals && kids > 0 && n(cfg.meal_count) > 0) {
    const amount = n(cfg.meal_count) * n(cfg.meal_price) * kids
    lines.push({ key: 'meals', label: 'อาหารในงาน (เด็ก)', detail: `รวม ${cfg.meal_count} มื้อ × ${n(cfg.meal_price).toLocaleString('th-TH')} × ${kids} คน`, amount })
  }

  const room = input.room_type_id ? cfg.roomTypes.find((r) => r.id === input.room_type_id) : null
  const nights = tripNights(input.check_in, input.check_out)
  if (room && input.rooms > 0 && nights > 0) {
    lines.push({ key: 'hotel', label: 'โรงแรม', detail: `${input.rooms} ห้อง × ${nights} คืน × ${n(room.price_per_night).toLocaleString('th-TH')}`, amount: input.rooms * nights * n(room.price_per_night) })
  }

  const arr = input.arrival_transfer_id ? cfg.transfers.find((t) => t.id === input.arrival_transfer_id) : null
  if (arr) lines.push({ key: 'arrival', label: 'รถรับจากสนามบิน', detail: 'ต่อครอบครัว', amount: n(arr.price) })
  const dep = input.departure_transfer_id ? cfg.transfers.find((t) => t.id === input.departure_transfer_id) : null
  if (dep) lines.push({ key: 'departure', label: 'รถส่งสนามบิน', detail: 'ต่อครอบครัว', amount: n(dep.price) })

  return { lines, total: lines.reduce((s, l) => s + l.amount, 0) }
}

export interface TripPaymentLike {
  kind: 'payment' | 'refund'
  amount: number
  status: 'pending' | 'confirmed' | 'rejected'
}

/**
 * Money state of one registration.
 *   paid    = confirmed payments − refunds already sent
 *   pending = slips waiting for admin
 *   due     = total − paid − pending  (>0 = must transfer more, <0 = we owe a refund)
 */
export function tripBalance(total: number, payments: TripPaymentLike[]) {
  let paid = 0
  let pending = 0
  for (const p of payments) {
    if (p.status === 'rejected') continue
    if (p.kind === 'refund') {
      if (p.status === 'confirmed') paid -= n(p.amount)
      continue
    }
    if (p.status === 'confirmed') paid += n(p.amount)
    else pending += n(p.amount)
  }
  const due = n(total) - paid - pending
  const state: 'unpaid' | 'partial' | 'pending' | 'paid' | 'refund' =
    due < 0 ? 'refund'
      : due === 0 ? (pending > 0 ? 'pending' : 'paid')
        : paid + pending > 0 ? 'partial' : 'unpaid'
  return { paid, pending, due, state }
}

export const TRIP_PAY_STATE_LABEL: Record<ReturnType<typeof tripBalance>['state'], string> = {
  unpaid: 'ยังไม่โอน',
  partial: 'โอนยังไม่ครบ',
  pending: 'รอตรวจสลิป',
  paid: 'โอนครบแล้ว',
  refund: 'รอคืนเงิน',
}

/** Passport must be valid ≥ 6 months after the trip ends (most countries' entry rule). */
export function passportTooSoon(expiry: string | null, tripEnd: string | null): boolean {
  if (!expiry || !tripEnd) return false
  const end = new Date(tripEnd + 'T00:00:00Z')
  end.setUTCMonth(end.getUTCMonth() + 6)
  return new Date(expiry + 'T00:00:00Z') < end
}
