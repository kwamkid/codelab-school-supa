// lib/vex/trip-pricing.ts
// ONE place that turns a trip registration into money — used by the LIFF form (live total),
// the server (authoritative snapshot in vex.trip_registrations.total_amount + price_lines) and admin.
// Rules (owner 2026-12-07 / 12-09):
//   prices of hotels / transfers / items are in trip.currency → each line × fx_rate, rounded UP to whole baht
//   coach fee   = fixed per team kid (baht)
//   rooms       = Σ picks: qty × Σ nights (night price by weekday: price_by_dow overrides price_per_night)
//   extra bed   = extra_bed_pct % of that room's night price, per bed per night
//   breakfast   = people who need one (everyone, or adults + kids ≥1.2 m where hotel.kid_breakfast_free) beyond the rooms' included breakfasts × nights × hotel.breakfast_price
//   dinner      = hotel.dinner_price × people × picked nights
//   transfers   = per person (everyone travelling) or per family
//   items       = required → every unit (× all dates) · optional → picked qty × picked dates
//   markup      = % of everything above + baht per family (both 0 today — owner: built in, not charged yet)
//   adjustments = admin lines in baht (shared room, discount …)
//   VAT         = 7% of everything above, only when the trip's prices are without VAT (vat_mode 'exclusive')
// Kids travelling with the coach (parent_accompanies=false): no hotel/transfer/dinner/breakfast here —
// the admin assigns their room and records the cost as an adjustment.

import type { TripAdjustment, TripConfig, TripItemPick, TripRoomPick, TripTravelerKind } from '@/lib/vex/trip-types'
import { VAT_RATE } from '@/lib/billing/labels'
import { tr } from '@/lib/i18n/parent'

export type TripPriceConfig = Pick<TripConfig,
  'coach_fee_per_kid' | 'vat_mode' | 'currency' | 'fx_rate' | 'markup_percent' | 'markup_per_family' | 'hotels' | 'transfers' | 'items'>

export interface TripPriceInput {
  travelers: { kind: TripTravelerKind; tall?: boolean | null }[]
  parent_accompanies: boolean
  hotel_id?: string | null
  room_picks?: TripRoomPick[] | null
  check_in?: string | null
  check_out?: string | null
  breakfast_extra?: boolean | null
  dinner_dates?: string[] | null
  dinner_qty?: number | null
  arrival_transfer_id?: string | null
  departure_transfer_id?: string | null
  item_picks?: TripItemPick[] | null
  adjustments?: TripAdjustment[] | null
}

export interface TripPriceLine {
  key: string
  label: string
  detail: string
  /** baht */
  amount: number
}

const n = (v: unknown) => Number(v) || 0

/** Nights between two 'YYYY-MM-DD' dates (pure date math, no timezone). */
export function tripNights(checkIn: string | null | undefined, checkOut: string | null | undefined): number {
  return nightDates(checkIn, checkOut).length
}

/** The date of every night slept: check_in … check_out − 1 day. */
export function nightDates(checkIn: string | null | undefined, checkOut: string | null | undefined): string[] {
  if (!checkIn || !checkOut || checkOut <= checkIn) return []
  const out: string[] = []
  const d = new Date(Date.UTC(+checkIn.slice(0, 4), +checkIn.slice(5, 7) - 1, +checkIn.slice(8, 10)))
  for (let i = 0; i < 60; i++) {
    const ymd = d.toISOString().slice(0, 10)
    if (ymd >= checkOut) break
    out.push(ymd)
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

/** JS weekday (0 Sun … 6 Sat) of a 'YYYY-MM-DD'. */
export const weekdayOf = (ymd: string) => new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10))).getUTCDay()

/** Price of one room for the night of `ymd`, in trip currency. */
export function roomNightPrice(room: { price_per_night: number; price_by_dow?: Record<string, number> | null }, ymd: string): number {
  const o = room.price_by_dow?.[String(weekdayOf(ymd))]
  return o != null && o !== ('' as any) ? n(o) : n(room.price_per_night)
}

/** Trip-currency amount → whole baht (rounded up so we never under-collect). */
export function toBaht(cfg: Pick<TripConfig, 'currency' | 'fx_rate'>, amount: number): number {
  const rate = cfg.currency === 'THB' ? 1 : n(cfg.fx_rate) || 1
  return Math.ceil(amount * rate - 1e-6)
}

/** People who need a breakfast at this hotel: everyone, or only ≥1.2 m where kids under that eat free. */
export function breakfastEaters(hotel: { kid_breakfast_free?: boolean | null }, heads: { people: number; tall: number }): number {
  return hotel.kid_breakfast_free ? heads.tall : heads.people
}

/** Head-counts used by every rule. */
export function tripHeads(travelers: TripPriceInput['travelers']) {
  const kids = travelers.filter((t) => t.kind === 'kid').length
  const children = travelers.filter((t) => t.kind === 'child').length
  const adults = travelers.filter((t) => t.kind === 'adult').length
  const tall = travelers.filter((t) => t.kind === 'adult' || t.tall !== false).length
  return { kids, children, adults, people: kids + children + adults, tall }
}

export function itemUnitCount(unit: string, heads: ReturnType<typeof tripHeads>): number {
  if (unit === 'family') return 1
  if (unit === 'kid') return heads.kids + heads.children
  if (unit === 'adult') return heads.adults
  return heads.people
}

export const ITEM_UNIT_LABEL: Record<string, string> = { person: tr('ต่อคน'), kid: tr('ต่อเด็ก'), adult: tr('ต่อผู้ใหญ่'), family: tr('ต่อครอบครัว') }

/** "4 คืน × $130 + ศ. $160 + ส. $180" — groups nights by price */
function nightBreakdown(prices: number[], fmt: (v: number) => string): string {
  const groups = new Map<number, number>()
  for (const p of prices) groups.set(p, (groups.get(p) || 0) + 1)
  return Array.from(groups.entries()).map(([p, c]) => tr('{0} คืน × {1}', c, fmt(p))).join(' + ')
}

export function priceTrip(cfg: TripPriceConfig, input: TripPriceInput, fmt: (v: number) => string = (v) => String(v)): { lines: TripPriceLine[]; total: number } {
  const lines: TripPriceLine[] = []
  const heads = tripHeads(input.travelers)
  const baht = (v: number) => toBaht(cfg, v)

  if (heads.kids > 0 && n(cfg.coach_fee_per_kid) > 0) {
    lines.push({ key: 'coach', label: tr('ค่าครูผู้ดูแล'), detail: tr('{0} คน × ฿{1}', heads.kids, n(cfg.coach_fee_per_kid).toLocaleString('th-TH')), amount: heads.kids * n(cfg.coach_fee_per_kid) })
  }

  const family = input.parent_accompanies
  const hotel = family && input.hotel_id ? cfg.hotels.find((h) => h.id === input.hotel_id) : null
  const nights = hotel ? nightDates(input.check_in, input.check_out) : []

  if (hotel && nights.length) {
    let included = 0
    for (const pick of input.room_picks || []) {
      const room = hotel.roomTypes.find((r) => r.id === pick.room_type_id)
      const qty = Math.max(0, Math.round(n(pick.qty)))
      if (!room || qty === 0) continue
      included += qty * n(room.breakfast_included)
      const prices = nights.map((d) => roomNightPrice(room, d))
      const sum = prices.reduce((s, p) => s + p, 0)
      lines.push({ key: `room:${room.id}`, label: tr('{0} · {1} × {2} ห้อง', hotel.name, room.name, qty), detail: tr('{0} ห้อง × ({1})', qty, nightBreakdown(prices, fmt)), amount: baht(qty * sum) })
      const beds = room.extra_bed_allowed ? Math.max(0, Math.round(n(pick.extra_beds))) : 0
      if (beds > 0) {
        const pct = n(hotel.extra_bed_pct) / 100
        lines.push({ key: `bed:${room.id}`, label: tr('เตียงเสริม ({0})', room.name), detail: tr('{0} เตียง × {1} คืน × {2}% ของค่าห้อง', beds, nights.length, n(hotel.extra_bed_pct)), amount: baht(beds * sum * pct) })
      }
    }
    const extraEaters = Math.max(0, breakfastEaters(hotel, heads) - included)
    if (input.breakfast_extra !== false && extraEaters > 0 && n(hotel.breakfast_price) > 0) {
      lines.push({ key: 'breakfast', label: tr('อาหารเช้าเพิ่ม'), detail: tr('{0} คน × {1} เช้า × {2} (ห้องรวมให้ {3} คน)', extraEaters, nights.length, fmt(n(hotel.breakfast_price)), included), amount: baht(extraEaters * nights.length * n(hotel.breakfast_price)) })
    }
    const dinnerNights = (input.dinner_dates || []).filter((d) => nights.includes(d))
    const dinnerQty = Math.min(heads.people, Math.max(0, Math.round(n(input.dinner_qty))))
    if (hotel.dinner_price != null && n(hotel.dinner_price) > 0 && dinnerNights.length && dinnerQty > 0) {
      lines.push({ key: 'dinner', label: tr('อาหารเย็น'), detail: tr('{0} คน × {1} มื้อ × {2}', dinnerQty, dinnerNights.length, fmt(n(hotel.dinner_price))), amount: baht(dinnerQty * dinnerNights.length * n(hotel.dinner_price)) })
    }
  }

  if (family) {
    for (const [key, id, label] of [['arrival', input.arrival_transfer_id, tr('รถขาไป')], ['departure', input.departure_transfer_id, tr('รถขากลับ')]] as const) {
      const t = id ? cfg.transfers.find((x) => x.id === id) : null
      if (!t || n(t.price) <= 0) continue
      const units = t.price_unit === 'person' ? heads.people : 1
      lines.push({ key, label: `${label} · ${t.city}`, detail: t.price_unit === 'person' ? tr('{0} คน × {1}', units, fmt(n(t.price))) : tr('ต่อครอบครัว {0}', fmt(n(t.price))), amount: baht(units * n(t.price)) })
    }
  }

  for (const item of cfg.items) {
    const max = itemUnitCount(item.unit, heads)
    if (max === 0 || n(item.price) <= 0) continue
    let qty: number
    let dates: number
    if (item.required) {
      qty = max
      dates = item.dates.length || 1
    } else {
      const pick = (input.item_picks || []).find((p) => p.item_id === item.id)
      if (!pick) continue
      qty = Math.min(max, Math.max(0, Math.round(n(pick.qty))))
      dates = item.dates.length ? (pick.dates || []).filter((d) => item.dates.includes(d)).length : 1
    }
    if (qty === 0 || dates === 0) continue
    const unitWord = item.unit === 'family' ? tr('ครอบครัว') : tr('คน')
    lines.push({
      key: `item:${item.id}`, label: item.name,
      detail: `${qty} ${unitWord}${item.dates.length ? tr(' × {0} วัน', dates) : ''} × ${fmt(n(item.price))}`,
      amount: baht(qty * dates * n(item.price)),
    })
  }

  const subtotal = lines.reduce((s, l) => s + l.amount, 0)
  if (n(cfg.markup_percent) > 0 && subtotal > 0) {
    lines.push({ key: 'markup', label: tr('ค่าดำเนินการ'), detail: `${n(cfg.markup_percent)}%`, amount: Math.ceil((subtotal * n(cfg.markup_percent)) / 100) })
  }
  if (n(cfg.markup_per_family) > 0 && heads.people > 0) {
    lines.push({ key: 'markup_family', label: tr('ค่าดำเนินการต่อครอบครัว'), detail: tr('ต่อครอบครัว'), amount: n(cfg.markup_per_family) })
  }

  for (const [i, a] of (input.adjustments || []).entries()) {
    if (!n(a.amount)) continue
    lines.push({ key: `adj:${i}`, label: a.label || tr('ปรับยอดโดยทีมงาน'), detail: tr('ทีมงานบันทึก'), amount: Math.round(n(a.amount)) })
  }

  const beforeVat = lines.reduce((s, l) => s + l.amount, 0)
  if (cfg.vat_mode === 'exclusive' && beforeVat > 0) {
    lines.push({ key: 'vat', label: tr('ภาษีมูลค่าเพิ่ม (VAT)'), detail: `${VAT_RATE}%`, amount: Math.ceil((beforeVat * VAT_RATE) / 100) })
  }
  return { lines, total: lines.reduce((s, l) => s + l.amount, 0) }
}

/** People vs beds of the picked rooms (warning only — small kids may share a bed). */
export function roomFit(cfg: Pick<TripConfig, 'hotels'>, hotelId: string | null | undefined, picks: TripRoomPick[] | null | undefined, people: number) {
  const hotel = hotelId ? cfg.hotels.find((h) => h.id === hotelId) : null
  let beds = 0
  let unknown = false
  for (const p of picks || []) {
    const room = hotel?.roomTypes.find((r) => r.id === p.room_type_id)
    if (!room) continue
    if (room.capacity == null) unknown = true
    beds += n(p.qty) * n(room.capacity) + (room.extra_bed_allowed ? n(p.extra_beds) : 0)
  }
  return { beds, short: !unknown && beds > 0 && people > beds ? people - beds : 0 }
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
  unpaid: tr('ยังไม่โอน'),
  partial: tr('โอนยังไม่ครบ'),
  pending: tr('รอตรวจสลิป'),
  paid: tr('โอนครบแล้ว'),
  refund: tr('รอคืนเงิน'),
}

/** Passport must be valid ≥ 6 months after the trip ends (most countries' entry rule). */
export function passportTooSoon(expiry: string | null, tripEnd: string | null): boolean {
  if (!expiry || !tripEnd) return false
  const end = new Date(tripEnd + 'T00:00:00Z')
  end.setUTCMonth(end.getUTCMonth() + 6)
  return new Date(expiry + 'T00:00:00Z') < end
}

/** Driving directions hotel → venue: China → Amap navigation (GCJ-02 as stored), else Google Maps directions. */
export function directionsLink(
  countryCode: string | null | undefined,
  from: { lat: number | null; lng: number | null; name: string },
  to: { lat: number | null; lng: number | null; name: string },
): string | null {
  if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) return null
  if (countryCode === 'CN') {
    return `https://uri.amap.com/navigation?from=${from.lng},${from.lat},${encodeURIComponent(from.name)}&to=${to.lng},${to.lat},${encodeURIComponent(to.name)}&mode=car&coordinate=gaode&callnative=1`
  }
  return `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=driving`
}

/** "Hotel (현지 이름)" → which language the bracketed local name is, for the copy button (owner 2026-12-26:
 *  a Korean name said "ชื่อจีน") */
const LOCAL_NAME_LANG: Record<string, string> = { CN: tr('จีน'), TW: tr('จีน'), HK: tr('จีน'), KR: tr('เกาหลี'), JP: tr('ญี่ปุ่น'), VN: tr('เวียดนาม'), TH: tr('ไทย') }
export function localNameLabel(countryCode: string | null | undefined): string {
  return tr('คัดลอกชื่อ{0}', LOCAL_NAME_LANG[(countryCode || '').toUpperCase()] || tr('ภาษาท้องถิ่น'))
}

/** Map link for a hotel/venue pin: China → Amap (GCJ-02 coords as stored), else Google Maps. */
export function mapLink(countryCode: string | null | undefined, p: { lat: number | null; lng: number | null; name: string; map_url?: string | null }): string | null {
  if (p.map_url) return p.map_url
  if (p.lat == null || p.lng == null) return null
  if (countryCode === 'CN') {
    return `https://uri.amap.com/marker?position=${p.lng},${p.lat}&name=${encodeURIComponent(p.name)}&coordinate=gaode&callnative=1`
  }
  return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`
}
