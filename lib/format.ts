// Shared display formatters (Thai dates, money, percentages).
// Pure + timezone-safe: date helpers take 'YYYY-MM' / 'YYYY-MM-DD' strings and
// never build a Date from them (server runs in UTC — see memory
// server-timezone-wall-clock), so they're safe in both server and client code.
// The `thai…` labels follow the language of a translated page (lib/i18n): '4 ต.ค. 69' · '4 Oct 2026' · '2026年10月4日'.
// Server and pages that are not translated: always Thai.

import { shownIn, tr } from '@/lib/i18n/core'

export const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
export const THAI_MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']

const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const ZH_DAYS = '日一二三四五六'

/** Names in the language of the page. month: 0–11 · weekday: 0 Sunday – 6 */
export const monthShort = (i: number) => ({ th: THAI_MONTHS_SHORT[i], en: EN_MONTHS[i].slice(0, 3), zh: `${i + 1}月` })[shownIn()]
export const monthFull = (i: number) => ({ th: THAI_MONTHS_FULL[i], en: EN_MONTHS[i], zh: `${i + 1}月` })[shownIn()]
export const weekdayShort = (i: number) => ({ th: THAI_WEEKDAYS_SHORT[i], en: EN_DAYS[i].slice(0, 3), zh: `周${ZH_DAYS[i]}` })[shownIn()]
export const weekdayFull = (i: number) => ({ th: THAI_WEEKDAYS_FULL[i], en: EN_DAYS[i], zh: `星期${ZH_DAYS[i]}` })[shownIn()]
/** 2027 → 2570 in Thai, 2027 elsewhere */
export const yearShown = (y: number) => (shownIn() === 'th' ? y + 543 : y)
/** 'YYYY-MM' → 'มกราคม 2570' · 'January 2027' · '2027年1月' */
export const monthYearLabel = (ym: string) => {
  const y = yearShown(+ym.slice(0, 4)); const m = monthFull(+ym.slice(5, 7) - 1)
  return shownIn() === 'zh' ? `${y}年${m}` : `${m} ${y}`
}
/** '10:00' → '10:00 น.' · '10:00' */
export const timeShown = (time: string) => (shownIn() === 'th' ? `${time} น.` : time)

/** 'YYYY-MM' → 'ก.ค. 69' (ปี พ.ศ. 2 หลัก) */
export function thaiMonthLabel(ym: string): string {
  if (shownIn() !== 'th') return shownIn() === 'zh' ? monthYearLabel(ym) : `${monthShort(+ym.slice(5, 7) - 1)} ${ym.slice(0, 4)}`
  return `${THAI_MONTHS_SHORT[+ym.slice(5, 7) - 1]} ${(+ym.slice(0, 4) + 543) % 100}`
}

/** 'YYYY-MM-DD' → '4 ต.ค. 69' · `{ year: false }` → '4 ต.ค.' · null/'' → '—' */
export function thaiDateLabel(ymd: string | null | undefined, opts: { year?: boolean } = {}): string {
  if (!ymd) return '—'
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  if (shownIn() === 'zh') return `${opts.year === false ? '' : `${y}年`}${m}月${d}日`
  const base = `${d} ${monthShort(m - 1)}`
  return opts.year === false ? base : `${base} ${shownIn() === 'th' ? (y + 543) % 100 : y}`
}

/** Two 'YYYY-MM-DD' → '7–9 เม.ย. 70' · '28 มิ.ย. – 2 ก.ค. 70' */
export function thaiDateRangeLabel(from: string, to: string, opts: { year?: boolean } = {}): string {
  if (from === to) return thaiDateLabel(from, opts)
  if (shownIn() === 'zh') return `${thaiDateLabel(from, opts)} – ${thaiDateLabel(to, { year: opts.year !== false && from.slice(0, 4) !== to.slice(0, 4) })}`
  if (from.slice(0, 7) === to.slice(0, 7)) return `${+from.slice(8, 10)}–${thaiDateLabel(to, opts)}`
  return `${thaiDateLabel(from, { year: opts.year !== false && from.slice(0, 4) !== to.slice(0, 4) })} – ${thaiDateLabel(to, opts)}`
}

export const THAI_WEEKDAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']

/** 'YYYY-MM-DD' → 'ศ. 18 ธ.ค.' (weekday from pure calendar math, no timezone) */
export function thaiWeekdayDateLabel(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  const day = weekdayShort(new Date(Date.UTC(y, m - 1, d)).getUTCDay())
  return shownIn() === 'zh' ? `${m}月${d}日 ${day}` : `${day} ${d} ${monthShort(m - 1)}`
}

export const THAI_WEEKDAYS_FULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']

/** 'YYYY-MM-DD' → 'วันเสาร์ที่ 9 ม.ค.' (for sentences) */
export function thaiFullWeekdayDateLabel(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  if (shownIn() !== 'th') {
    const day = weekdayFull(new Date(Date.UTC(y, m - 1, d)).getUTCDay())
    return shownIn() === 'zh' ? `${m}月${d}日${day}` : `${day} ${d} ${monthShort(m - 1)}`
  }
  return `วัน${THAI_WEEKDAYS_FULL[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}ที่ ${d} ${THAI_MONTHS_SHORT[m - 1]}`
}

/** Today's date in Bangkok as 'YYYY-MM-DD', whatever the device/server timezone. */
export function bangkokToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
}

/** A timestamp (ISO/timestamptz) → its Bangkok wall-clock { date:'YYYY-MM-DD', time:'HH:MM' }. */
export function bangkokParts(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: '', time: '' }
  const d = new Date(iso)
  return {
    date: d.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }),
    time: d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }),
  }
}

/** Bangkok wall-clock date + time → timestamptz string ('2027-01-31T23:59:00+07:00'). */
export function bangkokIso(date: string, time = '23:59'): string {
  return `${date}T${time || '23:59'}:00+07:00`
}

/** A timestamp → '31 ม.ค. 70 23:59' in Bangkok time. */
export function thaiDateTimeLabel(iso: string | null | undefined): string {
  if (!iso) return '—'
  const p = bangkokParts(iso)
  return `${thaiDateLabel(p.date)} ${p.time}`
}

/** Naive local 'YYYY-MM-DDTHH:MM' (no timezone) → '12 มี.ค. 70 14:30' — no Date parsing. */
export function thaiNaiveDateTimeLabel(v: string | null | undefined): string {
  if (!v) return '—'
  return `${thaiDateLabel(v.slice(0, 10))}${v.length > 10 ? ' ' + v.slice(11, 16) : ''}`
}

/** Current month in Bangkok as 'YYYY-MM'. */
export function bangkokMonth(): string {
  return bangkokToday().slice(0, 7)
}

/** 'YYYY-MM' shifted by n months (n may be negative). */
export function addMonthsYm(ym: string, n: number): string {
  const total = +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1) + n
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** 'YYYY-MM-DD' shifted by n days (n may be negative) — pure calendar math, no timezone. */
export function addDaysYmd(ymd: string, n: number): string {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10) + n))
  return d.toISOString().slice(0, 10)
}

/** Whole days between two 'YYYY-MM-DD' (b − a). */
export function daysBetweenYmd(a: string, b: string): number {
  const t = (v: string) => Date.UTC(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10))
  return Math.round((t(b) - t(a)) / 86_400_000)
}

/** A coming day from today: 'วันนี้' · 'พรุ่งนี้' · 'อีก 12 วัน' */
export function daysAwayLabel(ymd: string, today = bangkokToday()): string {
  const n = daysBetweenYmd(today, ymd)
  return n <= 0 ? tr('วันนี้') : n === 1 ? tr('พรุ่งนี้') : tr('อีก {0} วัน', n)
}

const thaiNumber = new Intl.NumberFormat('th-TH')

/** 1234567 → '1,234,567' */
export const formatNumber = (v: number | string | null | undefined) => thaiNumber.format(Math.round(Number(v) || 0))

/** 1234567 → '฿1,234,567' */
export const formatBaht = (v: number | string | null | undefined) => `฿${formatNumber(v)}`

const CURRENCY_SIGN: Record<string, string> = { THB: '฿', USD: '$', CNY: '¥', JPY: '¥', EUR: '€', SGD: 'S$', HKD: 'HK$', TWD: 'NT$', KRW: '₩', MYR: 'RM', GBP: '£', AUD: 'A$' }
/** every currency the app offers in a form */
export const CURRENCIES = Object.keys(CURRENCY_SIGN)
/** Money in any currency: (130,'USD') → '$130' · (12.5,'USD') → '$12.50' · unknown code → 'XYZ 130' */
export function formatMoney(v: number | string | null | undefined, currency = 'THB'): string {
  const n = Number(v) || 0
  const body = Number.isInteger(n) ? thaiNumber.format(n) : n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const sign = CURRENCY_SIGN[currency]
  return sign ? `${sign}${body}` : `${currency} ${body}`
}

/** Axis-friendly: 1500000 → '1.5M', 25000 → '25K' */
export function formatCompact(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`
  if (v >= 1e3) return `${Math.round(v / 1e3)}K`
  return String(v)
}

/** Whole percent of a/b, or null when b is 0. */
export const percent = (a: number, b: number): number | null => (b > 0 ? Math.round((a / b) * 100) : null)

/** '42%' or '—' when b is 0. */
export const percentText = (a: number, b: number): string => {
  const p = percent(a, b)
  return p == null ? '—' : `${p}%`
}

/** Seconds → short Thai duration: '45 วิ' · '12 นาที' · '1.5 ชม.' · '2.1 วัน' · '—' when null */
export function formatDuration(sec: number | string | null | undefined): string {
  if (sec == null || sec === '') return '—'
  const s = Number(sec)
  if (!Number.isFinite(s)) return '—'
  if (s < 60) return `${Math.round(s)} วิ`
  if (s < 3600) return `${Math.round(s / 60)} นาที`
  if (s < 86400) return `${(s / 3600).toFixed(1)} ชม.`
  return `${(s / 86400).toFixed(1)} วัน`
}
