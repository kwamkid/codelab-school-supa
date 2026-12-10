'use client'

// Read-only view of a sent trip answer (owner 2026-12-10): "ฟอร์มของฉัน" shows what the family picked and
// typed, one section per step with an icon — only what was chosen, nothing about options they skipped.

import { BedDouble, Bus, CalendarRange, MessageSquare, Phone, Users, Utensils, Wallet } from 'lucide-react'
import { formatBaht, thaiDateLabel, thaiNaiveDateTimeLabel, thaiWeekdayDateLabel } from '@/lib/format'
import { tripNights } from '@/lib/vex/trip-pricing'
import type { TripConfig, TripRegistration } from '@/lib/vex/trip-types'

const KIND = { kid: 'นักเรียน', adult: 'ผู้ใหญ่', child: 'ผู้ติดตาม (เด็ก)' } as const

function Block({ icon: Icon, title, children }: { icon: React.ComponentType<{ className?: string }>; title: string; children: React.ReactNode }) {
  return (
    <section className="answer-section">
      <h3 className="answer-title"><Icon className="h-5 w-5 text-primary" />{title}</h3>
      {children}
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="answer-row">
      <span className="text-gray-500">{label}</span>
      <span className="min-w-0 text-right font-medium">{children}</span>
    </div>
  )
}

export function TripAnswer({ trip, reg, kidNames }: { trip: TripConfig; reg: TripRegistration; kidNames: Record<string, string> }) {
  const hotel = reg.hotel_id ? trip.hotels.find((h) => h.id === reg.hotel_id) : null
  const rooms = (reg.room_picks || []).map((p) => ({ p, r: hotel?.roomTypes.find((x) => x.id === p.room_type_id) })).filter((x) => x.r)
  const transfer = (id?: string | null) => (id ? trip.transfers.find((t) => t.id === id) : null)
  const arr = transfer(reg.arrival_transfer_id)
  const dep = transfer(reg.departure_transfer_id)
  const items = (reg.item_picks || []).map((p) => ({ p, item: trip.items.find((i) => i.id === p.item_id) })).filter((x) => x.item)
  const dinner = reg.dinner_dates || []
  const nights = tripNights(reg.check_in, reg.check_out)
  const ticket = (t: NonNullable<typeof arr>) => (t.ticket_kind === 'train' ? 'เที่ยวรถไฟ' : 'เที่ยวบิน')

  return (
    <div className="space-y-2">
      <Block icon={Users} title={`ผู้เดินทาง ${reg.travelers.length} คน`}>
        <p className="text-gray-600">{reg.parent_accompanies ? 'ไปด้วยกันกับครอบครัว' : 'ฝากลูกไปกับคุณครู'}</p>
        {reg.travelers.map((t, i) => (
          <div key={t.id || i} className="answer-card">
            <p className="font-semibold">
              {t.kind === 'kid' && t.student_id ? kidNames[t.student_id] || t.passport_name : t.passport_name}
              <span className="font-normal text-gray-500"> · {KIND[t.kind]}</span>
            </p>
            <Row label="ชื่อตามพาสปอร์ต">{t.passport_name}</Row>
            <Row label="เลขพาสปอร์ต"><span className="num">{t.passport_number}</span></Row>
            <Row label="หมดอายุ">{thaiDateLabel(t.passport_expiry)}</Row>
            <Row label="วันเกิด">{thaiDateLabel(t.birth_date)}</Row>
            {t.kind !== 'adult' && reg.parent_accompanies && <Row label="ส่วนสูง">{t.tall === false ? 'ต่ำกว่า 1.2 ม.' : '1.2 ม. ขึ้นไป'}</Row>}
            {t.diet && <Row label="อาหารพิเศษ">{t.diet}</Row>}
          </div>
        ))}
      </Block>

      {(reg.contact_name || reg.contact_phone) && (
        <Block icon={Phone} title="ผู้ติดต่อ">
          {reg.contact_name && <Row label="ชื่อ">{reg.contact_name}</Row>}
          {reg.contact_phone && <Row label="เบอร์โทร"><span className="num">{reg.contact_phone}</span></Row>}
        </Block>
      )}

      {reg.travel_from && (
        <Block icon={CalendarRange} title="วันเดินทาง">
          <Row label="ไป – กลับ">{thaiDateLabel(reg.travel_from)} – {thaiDateLabel(reg.travel_to ?? null)}</Row>
        </Block>
      )}

      {reg.parent_accompanies && (
        <Block icon={BedDouble} title="ที่พัก">
          {hotel ? (
            <>
              <p className="font-semibold">{hotel.name}</p>
              <Row label="เข้าพัก">{thaiDateLabel(reg.check_in ?? null)} – {thaiDateLabel(reg.check_out ?? null)} · {nights} คืน</Row>
              {rooms.map(({ p, r }) => (
                <Row key={p.room_type_id} label={r!.name}>{p.qty} ห้อง{p.extra_beds ? ` + เตียงเสริม ${p.extra_beds}` : ''}</Row>
              ))}
              {(hotel.breakfast_price ?? 0) > 0 && <Row label="อาหารเช้าคนที่เกิน">{reg.breakfast_extra === false ? 'ไม่รับ' : 'รับ'}</Row>}
              {dinner.length > 0 && <Row label={`อาหารเย็น ${reg.dinner_qty || 0} คน`}>{dinner.map((d) => thaiWeekdayDateLabel(d)).join(', ')}</Row>}
            </>
          ) : <p>จองที่พักเอง</p>}
        </Block>
      )}

      {(arr || dep) && (
        <Block icon={Bus} title="การเดินทาง">
          {arr && (
            <div className="answer-card">
              <p className="font-semibold">ขาไป · {arr.city}</p>
              {arr.route && <p className="text-gray-600">{arr.route}</p>}
              <Row label={ticket(arr)}><span className="num">{reg.arrival_flight}</span></Row>
              <Row label="ถึง">{thaiNaiveDateTimeLabel(reg.arrival_at ?? null)}</Row>
            </div>
          )}
          {dep && (
            <div className="answer-card">
              <p className="font-semibold">ขากลับ · {dep.city}</p>
              {dep.route && <p className="text-gray-600">{dep.route}</p>}
              <Row label={ticket(dep)}><span className="num">{reg.departure_flight}</span></Row>
              <Row label="ออก">{thaiNaiveDateTimeLabel(reg.departure_at ?? null)}</Row>
            </div>
          )}
        </Block>
      )}

      {items.length > 0 && (
        <Block icon={Utensils} title="อาหาร + อื่น ๆ">
          {items.map(({ p, item }) => (
            <Row key={p.item_id} label={item!.name}>{p.qty} คน{p.dates.length ? ` · ${p.dates.map((d) => thaiWeekdayDateLabel(d)).join(', ')}` : ''}</Row>
          ))}
        </Block>
      )}

      {reg.note && (
        <Block icon={MessageSquare} title="หมายเหตุ">
          <p className="whitespace-pre-line">{reg.note}</p>
        </Block>
      )}

      {(reg.price_lines?.length || 0) > 0 && (
        <Block icon={Wallet} title="ค่าใช้จ่าย">
          {reg.price_lines!.map((l) => (
            <div key={l.key} className="answer-row">
              <span className="min-w-0">{l.label}{l.detail && <span className="block text-sm text-gray-500">{l.detail}</span>}</span>
              <span className="num shrink-0">{formatBaht(l.amount)}</span>
            </div>
          ))}
          <div className="answer-row answer-total"><span>รวม</span><span className="num">{formatBaht(reg.total_amount)}</span></div>
        </Block>
      )}
    </div>
  )
}
