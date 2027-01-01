'use client'

// Read-only view of a sent trip answer (owner 2026-12-10): "ฟอร์มของฉัน" shows what the family picked and
// typed, one section per step with an icon — only what was chosen, nothing about options they skipped.

import { BedDouble, Bus, CalendarRange, MessageSquare, Phone, Users, Utensils, Wallet } from 'lucide-react'
import { formatBaht, thaiDateLabel, thaiNaiveDateTimeLabel, thaiWeekdayDateLabel } from '@/lib/format'
import { tripNights } from '@/lib/vex/trip-pricing'
import type { TripConfig, TripRegistration } from '@/lib/vex/trip-types'
import { tr } from '@/lib/i18n/parent'

const KIND = { kid: tr('นักเรียน'), adult: tr('ผู้ใหญ่'), child: tr('ผู้ติดตาม (เด็ก)') } as const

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
  const ticket = (t: NonNullable<typeof arr>) => (t.ticket_kind === 'train' ? tr('เที่ยวรถไฟ') : tr('เที่ยวบิน'))

  return (
    <div className="space-y-2">
      <Block icon={Users} title={tr('ผู้เดินทาง {0} คน', reg.travelers.length)}>
        <p className="text-gray-600">{reg.parent_accompanies ? tr('ไปด้วยกันกับครอบครัว') : tr('ฝากลูกไปกับคุณครู')}</p>
        {reg.travelers.map((t, i) => (
          <div key={t.id || i} className="answer-card">
            <p className="font-semibold">
              {t.kind === 'kid' && t.student_id ? kidNames[t.student_id] || t.passport_name : t.passport_name}
              <span className="font-normal text-gray-500"> · {KIND[t.kind]}</span>
            </p>
            <Row label={tr('ชื่อตามพาสปอร์ต')}>{t.passport_name}</Row>
            <Row label={tr('เลขพาสปอร์ต')}><span className="num">{t.passport_number}</span></Row>
            <Row label={tr('หมดอายุ')}>{thaiDateLabel(t.passport_expiry)}</Row>
            <Row label={tr('วันเกิด')}>{thaiDateLabel(t.birth_date)}</Row>
            {t.kind !== 'adult' && reg.parent_accompanies && <Row label={tr('ส่วนสูง')}>{t.tall === false ? tr('ต่ำกว่า 1.2 ม.') : tr('1.2 ม. ขึ้นไป')}</Row>}
            {t.diet && <Row label={tr('อาหารพิเศษ')}>{t.diet}</Row>}
          </div>
        ))}
      </Block>

      {(reg.contact_name || reg.contact_phone) && (
        <Block icon={Phone} title={tr('ผู้ติดต่อ')}>
          {reg.contact_name && <Row label={tr('ชื่อ')}>{reg.contact_name}</Row>}
          {reg.contact_phone && <Row label={tr('เบอร์โทร')}><span className="num">{reg.contact_phone}</span></Row>}
        </Block>
      )}

      {reg.travel_from && (
        <Block icon={CalendarRange} title={tr('วันเดินทาง')}>
          <Row label={tr('ไป – กลับ')}>{thaiDateLabel(reg.travel_from)} – {thaiDateLabel(reg.travel_to ?? null)}</Row>
        </Block>
      )}

      {reg.parent_accompanies && (
        <Block icon={BedDouble} title={tr('ที่พัก')}>
          {hotel ? (
            <>
              <p className="font-semibold">{hotel.name}</p>
              <Row label={tr('เข้าพัก')}>{tr('{0} – {1} · {2} คืน', thaiDateLabel(reg.check_in ?? null), thaiDateLabel(reg.check_out ?? null), nights)}</Row>
              {rooms.map(({ p, r }) => (
                <Row key={p.room_type_id} label={r!.name}>{tr('{0} ห้อง{1}', p.qty, p.extra_beds ? tr(' + เตียงเสริม {0}', p.extra_beds) : '')}</Row>
              ))}
              {(hotel.breakfast_price ?? 0) > 0 && <Row label={tr('อาหารเช้าคนที่เกิน')}>{reg.breakfast_extra === false ? tr('ไม่รับ') : tr('รับ')}</Row>}
              {dinner.length > 0 && <Row label={tr('อาหารเย็น {0} คน', reg.dinner_qty || 0)}>{dinner.map((d) => thaiWeekdayDateLabel(d)).join(', ')}</Row>}
            </>
          ) : <p>{tr('จองที่พักเอง')}</p>}
        </Block>
      )}

      {(arr || dep) && (
        <Block icon={Bus} title={tr('การเดินทาง')}>
          {arr && (
            <div className="answer-card">
              <p className="font-semibold">{tr('ขาไป · {0}', arr.city)}</p>
              {arr.route && <p className="text-gray-600">{arr.route}</p>}
              <Row label={ticket(arr)}><span className="num">{reg.arrival_flight}</span></Row>
              <Row label={tr('ถึง')}>{thaiNaiveDateTimeLabel(reg.arrival_at ?? null)}</Row>
            </div>
          )}
          {dep && (
            <div className="answer-card">
              <p className="font-semibold">{tr('ขากลับ · {0}', dep.city)}</p>
              {dep.route && <p className="text-gray-600">{dep.route}</p>}
              <Row label={ticket(dep)}><span className="num">{reg.departure_flight}</span></Row>
              <Row label={tr('ออก')}>{thaiNaiveDateTimeLabel(reg.departure_at ?? null)}</Row>
            </div>
          )}
        </Block>
      )}

      {items.length > 0 && (
        <Block icon={Utensils} title={tr('อาหาร + อื่น ๆ')}>
          {items.map(({ p, item }) => (
            <Row key={p.item_id} label={item!.name}>{tr('{0} คน{1}', p.qty, p.dates.length ? ` · ${p.dates.map((d) => thaiWeekdayDateLabel(d)).join(', ')}` : '')}</Row>
          ))}
        </Block>
      )}

      {reg.note && (
        <Block icon={MessageSquare} title={tr('หมายเหตุ')}>
          <p className="whitespace-pre-line">{reg.note}</p>
        </Block>
      )}

      {(reg.price_lines?.length || 0) > 0 && (
        <Block icon={Wallet} title={tr('ค่าใช้จ่าย')}>
          {reg.price_lines!.map((l) => (
            <div key={l.key} className="answer-row">
              <span className="min-w-0">{l.label}{l.detail && <span className="block text-sm text-gray-500">{l.detail}</span>}</span>
              <span className="num shrink-0">{formatBaht(l.amount)}</span>
            </div>
          ))}
          <div className="answer-row answer-total"><span>{tr('รวม')}</span><span className="num">{formatBaht(reg.total_amount)}</span></div>
        </Block>
      )}
    </div>
  )
}
