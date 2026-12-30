// Special days and camps for the marketing plan list (/marketing/plans, super_admin; owner 30 Dec 2026).
// A row without `planSlug` shows "ยังไม่ได้ทำ". Full plan written → add it to lib/marketing/plans.ts and set planSlug here.
// Dates are drafts. Sources checked 30 Dec 2026: Bangkok Patana, King's Bangkok and TCIS 2026-27 calendars,
// Bank of Thailand holidays 2570, Thai state schools closed 1 Apr – 15 May. Camp weeks skip public holidays
// and follow our own 2026 camps (3 days a week, 09:00–15:00).

import type { PillTone } from '@/components/ui/pill'

export type Audience = 'all' | 'thai' | 'inter'

export const AUDIENCE: Record<Audience, { label: string; tone: PillTone }> = {
  all: { label: 'ทุกครอบครัว', tone: 'violet' },
  thai: { label: 'โรงเรียนไทย', tone: 'blue' },
  inter: { label: 'โรงเรียนอินเตอร์', tone: 'pink' },
}

export interface SpecialDay {
  key: string
  name: string
  date: string
  audience: Audience
  /** Draft idea, one line */
  idea: string
  /** When work on it should start */
  prepare: string
  planSlug?: string
}

export interface Camp {
  key: string
  name: string
  audience: Exclude<Audience, 'all'>
  /** School break this camp sits in */
  breakText: string
  weeks: { start: string; end: string }[]
  prepare: string
  note: string
  planSlug?: string
}

export const CAMP_HOURS = '3 วันต่อรอบ 09:00–15:00 น.'

export const CAMPS: Camp[] = [
  {
    key: 'half-term-feb-2570', name: 'แคมป์ปิดกลางเทอม ก.พ.', audience: 'inter', prepare: '2027-01-11',
    breakText: 'หยุดกลางเทอมราว 20–28 ก.พ. 70',
    weeks: [{ start: '2027-02-24', end: '2027-02-26' }],
    note: 'เว้นวันจันทร์ที่ 22 ก.พ. ที่เป็นวันหยุดชดเชยมาฆบูชา',
  },
  {
    key: 'summer-thai-2570', name: 'ซัมเมอร์แคมป์ เด็กไทย', audience: 'thai', prepare: '2027-02-01',
    breakText: 'ปิดเทอมใหญ่ 1 เม.ย. – 15 พ.ค. 70',
    weeks: [
      { start: '2027-04-07', end: '2027-04-09' }, { start: '2027-04-19', end: '2027-04-21' }, { start: '2027-04-26', end: '2027-04-28' },
      { start: '2027-05-05', end: '2027-05-07' }, { start: '2027-05-10', end: '2027-05-12' },
    ],
    note: 'เว้นวันจักรี สงกรานต์ และวันหยุดต้น พ.ค. รอบแรกตรงกับช่วงหยุดสงกรานต์ของอินเตอร์ รับได้ทั้งสองกลุ่ม โรงเรียนเอกชนบางแห่งปิดก่อน เม.ย.',
  },
  {
    key: 'summer-inter-2570', name: 'ซัมเมอร์แคมป์ เด็กอินเตอร์', audience: 'inter', prepare: '2027-04-05',
    breakText: 'ปิดเทอมกลาง–ปลาย มิ.ย. ถึงกลาง–ปลาย ส.ค. 70',
    weeks: [
      { start: '2027-06-14', end: '2027-06-16' }, { start: '2027-06-21', end: '2027-06-23' }, { start: '2027-06-28', end: '2027-06-30' },
      { start: '2027-07-05', end: '2027-07-07' }, { start: '2027-07-12', end: '2027-07-14' }, { start: '2027-07-21', end: '2027-07-23' },
      { start: '2027-08-02', end: '2027-08-04' }, { start: '2027-08-09', end: '2027-08-11' }, { start: '2027-08-16', end: '2027-08-18' },
    ],
    note: 'ปีที่แล้วเด็กมามากสุดช่วงปลาย มิ.ย. ถึงกลาง ก.ค. สองรอบแรกบางโรงเรียนยังไม่ปิด เว้นสัปดาห์สุดท้ายของ ก.ค. ที่มีวันหยุด',
  },
  {
    key: 'october-2570', name: 'แคมป์ปิดเทอม ต.ค.', audience: 'thai', prepare: '2027-08-23',
    breakText: 'ปิดเทอมเล็กราว 11–31 ต.ค. 70',
    weeks: [{ start: '2027-10-18', end: '2027-10-20' }, { start: '2027-10-27', end: '2027-10-29' }],
    note: 'หลายโรงเรียนอินเตอร์หยุดกลางเทอมช่วงเดียวกัน แต่ปฏิทินปีการศึกษาหน้ายังต้องเช็กอีกที',
  },
  {
    key: 'winter-2570', name: 'แคมป์ปิดเทอม ธ.ค.', audience: 'inter', prepare: '2027-10-25',
    breakText: 'ปิดเทอมคริสต์มาส ราวกลาง ธ.ค. 70 ถึงต้น ม.ค. 71',
    weeks: [{ start: '2027-12-20', end: '2027-12-22' }],
    note: 'รอปฏิทินปีการศึกษาหน้าของโรงเรียนก่อนยืนยัน',
  },
]

export const SPECIAL_DAYS: SpecialDay[] = [
  { key: 'childrens-day', name: 'วันเด็ก', date: '2027-01-09', audience: 'all', prepare: '2026-12-29', idea: 'เวิร์กช็อปยิงถล่มป้อม 3 ธีม เข้าร่วมฟรี', planSlug: 'childrens-day-2570' },
  { key: 'teachers-day', name: 'วันครู', date: '2027-01-16', audience: 'all', prepare: '2027-01-11', idea: 'โพสต์ขอบคุณครู ให้เด็กเขียนการ์ดหรือพูดถึงครูที่ตัวเองชอบ' },
  { key: 'inventors-day', name: 'วันนักประดิษฐ์', date: '2027-02-02', audience: 'all', prepare: '2027-01-18', idea: 'รวมผลงานที่เด็ก CodeLab คิดเอง ให้น้องเล่าว่าทำอะไรได้' },
  { key: 'chinese-new-year', name: 'ตรุษจีน', date: '2027-02-06', audience: 'all', prepare: '2027-01-18', idea: 'โพสต์อวยพร และเวิร์กช็อปต่อหุ่นเชิดสิงโตด้วย VEX GO' },
  { key: 'valentine', name: 'วาเลนไทน์', date: '2027-02-14', audience: 'all', prepare: '2027-01-25', idea: 'ชวนพ่อแม่มาต่อหุ่นคู่กับลูก 1 รอบ' },
  { key: 'womens-day', name: 'วันสตรีสากล', date: '2027-03-08', audience: 'all', prepare: '2027-02-22', idea: 'เล่าเรื่องเด็กผู้หญิงในทีมหุ่นยนต์ของเรา' },
  { key: 'family-day', name: 'สงกรานต์ และวันครอบครัว', date: '2027-04-14', audience: 'all', prepare: '2027-03-22', idea: 'โพสต์สวัสดีปีใหม่ไทย และคลิปพ่อแม่ลูกช่วยกันต่อหุ่น' },
  { key: 'mothers-day-inter', name: 'วันแม่สากล', date: '2027-05-09', audience: 'inter', prepare: '2027-04-19', idea: 'โพสต์ภาษาอังกฤษ เด็กทำของขวัญให้แม่จากชิ้นส่วนหุ่นยนต์' },
  { key: 'back-to-school-thai', name: 'เปิดเทอมโรงเรียนไทย', date: '2027-05-17', audience: 'thai', prepare: '2027-04-26', idea: 'เปิดรับคลาสเสาร์–อาทิตย์รอบใหม่ พร้อมทดลองเรียนฟรี' },
  { key: 'fathers-day-inter', name: 'วันพ่อสากล', date: '2027-06-20', audience: 'inter', prepare: '2027-05-31', idea: 'โพสต์ภาษาอังกฤษ ชวนพ่อมาแข่งบังคับหุ่นกับลูก' },
  { key: 'mothers-day', name: 'วันแม่', date: '2027-08-12', audience: 'all', prepare: '2027-07-19', idea: 'เวิร์กช็อปแม่ลูก ต่อหุ่นส่งดอกมะลิให้แม่' },
  { key: 'science-day', name: 'วันวิทยาศาสตร์', date: '2027-08-18', audience: 'all', prepare: '2027-07-26', idea: 'เปิดบ้านให้ลอง Coding และ Robotics ฟรี' },
  { key: 'back-to-school-inter', name: 'เปิดเทอมโรงเรียนอินเตอร์', date: '2027-08-23', audience: 'inter', prepare: '2027-08-02', idea: 'โพสต์ภาษาอังกฤษ ชวนเรียนต่อหลังจบซัมเมอร์แคมป์ (วันเปิดเทอมต่างกันแต่ละโรงเรียน)' },
  { key: 'programmers-day', name: 'วันโปรแกรมเมอร์', date: '2027-09-13', audience: 'all', prepare: '2027-08-30', idea: 'ให้เด็กโชว์โปรแกรม Python ที่เขียนเอง' },
  { key: 'halloween', name: 'ฮาโลวีน', date: '2027-10-31', audience: 'all', prepare: '2027-10-04', idea: 'แต่งตัวมาเรียน และต่อหุ่นแจกขนม' },
  { key: 'fathers-day', name: 'วันพ่อ', date: '2027-12-05', audience: 'all', prepare: '2027-11-08', idea: 'พ่อลูกจับคู่ ต่อรถแข่งแล้วลงสนามด้วยกัน' },
  { key: 'christmas', name: 'คริสต์มาส', date: '2027-12-25', audience: 'all', prepare: '2027-11-29', idea: 'ต่อเลื่อนซานตาส่งของขวัญ และโพสต์ปิดท้ายปี' },
  { key: 'childrens-day-2571', name: 'วันเด็กปี 2571', date: '2028-01-08', audience: 'all', prepare: '2027-11-15', idea: 'เอาผลของปีนี้มาปรับ แล้ววางเกมใหม่' },
]
