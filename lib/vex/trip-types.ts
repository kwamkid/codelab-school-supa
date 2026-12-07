// lib/vex/trip-types.ts
// Shapes of VEX overseas trips — client-safe (no server imports). Data layer: lib/vex/trips.ts

import type { Level } from '@/lib/vex/types'

export interface TripRoomType { id: string; hotel_id: string; name: string; capacity: number | null; price_per_night: number; sort_order: number }
export interface TripHotel { id: string; trip_id: string; name: string; note: string | null; sort_order: number; roomTypes: TripRoomType[] }
export interface TripTransfer {
  id: string; trip_id: string; direction: 'arrival' | 'departure'; city: string; route: string | null
  schedule_note: string | null; price: number; min_families: number | null; sort_order: number
}
export interface Trip {
  id: string; name: string; country_code: string | null; city: string | null; levels: Level[]; date_start: string | null; date_end: string | null
  deadline: string; is_open: boolean; info_html: string | null
  coach_fee_per_kid: number; meal_count: number; meal_price: number
  bank_name: string | null; bank_account_name: string | null; bank_account_number: string | null
  created_at: string; updated_at: string
}
export interface TripConfig extends Trip { hotels: TripHotel[]; transfers: TripTransfer[] }

export interface TripTravelerInput {
  kind: 'kid' | 'adult'; student_id?: string | null
  passport_name: string; passport_number: string; passport_expiry: string; birth_date: string
}
export interface TripRegistrationInput {
  parent_accompanies: boolean
  contact_name?: string | null; contact_phone?: string | null
  room_type_id?: string | null; rooms?: number; check_in?: string | null; check_out?: string | null
  arrival_transfer_id?: string | null; arrival_flight?: string | null; arrival_at?: string | null
  departure_transfer_id?: string | null; departure_flight?: string | null; departure_at?: string | null
  want_meals?: boolean; note?: string | null
  travelers: TripTravelerInput[]
}


export interface TripTraveler extends TripTravelerInput { id?: string; registration_id?: string; sort_order?: number; studentName?: string | null }
export interface TripPayment {
  id: string; registration_id?: string; kind: 'payment' | 'refund'; amount: number; status: 'pending' | 'confirmed' | 'rejected'
  transferred_at: string | null; note: string | null; created_at: string; created_by_name?: string | null
  reviewed_by?: string | null; slipUrl?: string | null
}
export interface TripRegistration extends Omit<TripRegistrationInput, 'travelers'> {
  id: string; trip_id: string; parent_id: string; total_amount: number; status: 'submitted' | 'cancelled'
  updated_by_name: string | null; created_at: string; updated_at: string
  travelers: TripTraveler[]; payments: TripPayment[]
}
