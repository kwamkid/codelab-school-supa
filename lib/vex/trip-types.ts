// lib/vex/trip-types.ts
// Shapes of VEX overseas trips — client-safe (no server imports). Data layer: lib/vex/trips.ts
// Prices of hotels / transfers / items are in the trip's currency (trip.currency, × fx_rate → baht);
// coach fee, markup and admin adjustments are always baht. Money rules: lib/vex/trip-pricing.ts

import type { Level } from '@/lib/vex/types'

export interface TripRoomType {
  id: string; hotel_id: string; name: string; capacity: number | null
  /** base price per night (every night not listed in price_by_dow) */
  price_per_night: number
  /** night-of-week overrides, key = JS weekday of the night (0 Sun … 5 Fri, 6 Sat) */
  price_by_dow: Record<string, number>
  breakfast_included: number
  extra_bed_allowed: boolean
  sort_order: number
}
export interface TripHotel {
  id: string; trip_id: string; name: string; note: string | null; sort_order: number
  stars: string | null
  /** e.g. "50 ม. จากสนาม · ในสวน" */
  location_note: string | null
  /** coordinates in the map's own system (China = GCJ-02 / Amap) */
  lat: number | null; lng: number | null
  map_url: string | null
  /** extra breakfast per person per night (people beyond the room's included breakfasts) */
  breakfast_price: number | null
  /** kids under 1.2 m eat breakfast free here (only some hotels) — then only ≥1.2 m people count */
  kid_breakfast_free: boolean
  /** dinner per person per night, null = no dinner offered */
  dinner_price: number | null
  extra_bed_pct: number
  badge: string | null
  roomTypes: TripRoomType[]
}
export interface TripTransfer {
  id: string; trip_id: string; direction: 'arrival' | 'departure'; city: string; route: string | null
  schedule_note: string | null; price: number; min_families: number | null; sort_order: number
  price_unit: 'person' | 'family'
  ticket_kind: 'flight' | 'train'
  hotel_guests_only: boolean
}
export type TripItemUnit = 'person' | 'kid' | 'adult' | 'family'
export interface TripItem {
  id: string; trip_id: string; name: string; note: string | null; unit: TripItemUnit
  /** empty = once per trip; else the parent picks dates and pays per date */
  dates: string[]
  required: boolean
  price: number
  sort_order: number
}
export interface Trip {
  id: string; name: string; season: string; country_code: string | null; city: string | null; levels: Level[]; date_start: string | null; date_end: string | null
  deadline: string; is_open: boolean; info_html: string | null
  coach_fee_per_kid: number
  currency: string; fx_rate: number
  /** paper for parents' money: none = receipt · inclusive = tax invoice (price includes VAT) */
  vat_mode: 'none' | 'inclusive' | 'exclusive'
  markup_percent: number; markup_per_family: number
  venue_name: string | null; venue_lat: number | null; venue_lng: number | null
  /** one notice per line (park fee, beds are limited …) */
  notices: string | null
  /** one condition per line; non-empty = parent must tick "รับทราบ" */
  refund_terms: string | null
  created_at: string; updated_at: string
}
export interface TripConfig extends Trip { hotels: TripHotel[]; transfers: TripTransfer[]; items: TripItem[] }

export type TripTravelerKind = 'kid' | 'adult' | 'child'
export interface TripTravelerInput {
  /** kid = team member · adult = parent/guardian · child = family follower not on a team */
  kind: TripTravelerKind; student_id?: string | null
  passport_name: string; passport_number: string; passport_expiry: string; birth_date: string
  /** taller than 1.2 m (pays breakfast as an adult) — adults always true */
  tall?: boolean
  diet?: string | null
}
export interface TripRoomPick { room_type_id: string; qty: number; extra_beds: number }
export interface TripItemPick { item_id: string; dates: string[]; qty: number }
export interface TripAdjustment { label: string; amount: number }

export interface TripRegistrationInput {
  /** true = family goes too · false = kids travel with the coach (admin arranges their room) */
  parent_accompanies: boolean
  contact_name?: string | null; contact_phone?: string | null
  travel_from?: string | null; travel_to?: string | null
  hotel_id?: string | null
  room_picks?: TripRoomPick[]
  check_in?: string | null; check_out?: string | null
  breakfast_extra?: boolean
  dinner_dates?: string[]; dinner_qty?: number
  arrival_transfer_id?: string | null; arrival_flight?: string | null; arrival_at?: string | null
  departure_transfer_id?: string | null; departure_flight?: string | null; departure_at?: string | null
  item_picks?: TripItemPick[]
  terms_accepted?: boolean
  note?: string | null
  travelers: TripTravelerInput[]
}

export interface TripTraveler extends TripTravelerInput { id?: string; registration_id?: string; sort_order?: number; team_id?: string | null; room_note?: string | null; studentName?: string | null; teamNumber?: string | null }
export interface TripPayment {
  id: string; registration_id?: string; kind: 'payment' | 'refund'; amount: number; status: 'pending' | 'confirmed' | 'rejected'
  transferred_at: string | null; note: string | null; created_at: string; created_by_name?: string | null
  reviewed_by?: string | null; slipUrl?: string | null
  tax_invoice_id?: string | null; receipt_id?: string | null; credit_note_id?: string | null
}
export interface TripRegistration extends Omit<TripRegistrationInput, 'travelers' | 'terms_accepted'> {
  id: string; trip_id: string; parent_id: string; branch_id: string | null; total_amount: number; status: 'submitted' | 'cancelled'
  /** made from the admin test page (lib/server/form-test.ts) — never counted */
  is_test?: boolean
  adjustments: TripAdjustment[]; admin_note: string | null; terms_accepted_at: string | null
  /** staff approved → payment opens for the parent, parent edits locked (null = waiting for review) */
  approved_at?: string | null; approved_by_name?: string | null
  /** server snapshot of the priced lines at the last save / re-price */
  price_lines?: { key: string; label: string; detail: string; amount: number }[]
  updated_by_name: string | null; created_at: string; updated_at: string
  travelers: TripTraveler[]; payments: TripPayment[]
}
