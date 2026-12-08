/* Date range presets — ทะเบียนช่วงเวลาสำเร็จรูปเดียวของทั้งแอป (aoo-techstack/ui/DATE-RANGE-PICKER.md)
 * ต้นทาง: aoocommerce `lib/date-range-presets.ts`
 *
 * ใช้ 2 ที่: ปุ่มลัดใน DateRangePicker (วันนี้ · สัปดาห์นี้ · เดือนนี้ …) และค่าเริ่มต้นของ
 * หน้า list (เช่น `defaultRange: 'this_month'`)
 *
 * ⛔ ห้ามคำนวณช่วงเวลาเองในหน้า — "เดือนนี้" ต้องแปลว่าเหมือนกันทุกที่ ไม่ใช่บางหน้านับถึงวันนี้
 *    บางหน้านับถึงสิ้นเดือน · อยากได้ช่วงใหม่ = เพิ่มที่นี่ ได้ทั้งปุ่มลัดและค่าเริ่มต้นพร้อมกัน
 * สัปดาห์เริ่ม **วันจันทร์** ตามที่คนไทยใช้จริง (date-fns ตั้งต้นเป็นวันอาทิตย์)
 * deps: date-fns ^4
 */

import {
  endOfMonth, endOfWeek, endOfYear, startOfDay, startOfMonth, startOfWeek, startOfYear,
  subDays, subMonths, subYears,
} from 'date-fns';

export type DateRangePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'last_90_days'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'last_year';

export interface DateRangePresetDef {
  key: DateRangePreset;
  /** ป้ายภาษาไทย (default) — ภาษาอื่นส่ง `labels.presets` ให้ DateRangePicker แทน */
  label: string;
  /** `now` ส่งได้เพื่อเทสต์ — ไม่ส่ง = ตอนนี้ */
  getValue: (now?: Date) => { from: Date; to: Date };
}

const WEEK_OPTS = { weekStartsOn: 1 as const };

/** เรียงตามที่แสดงในปุ่มลัด — จากช่วงแคบไปกว้าง */
export const DATE_RANGE_PRESETS: DateRangePresetDef[] = [
  {
    key: 'today',
    label: 'วันนี้',
    getValue: (now = new Date()) => { const t = startOfDay(now); return { from: t, to: t }; },
  },
  {
    key: 'yesterday',
    label: 'เมื่อวาน',
    getValue: (now = new Date()) => { const y = subDays(startOfDay(now), 1); return { from: y, to: y }; },
  },
  {
    key: 'this_week',
    label: 'สัปดาห์นี้',
    getValue: (now = new Date()) => ({ from: startOfWeek(now, WEEK_OPTS), to: endOfWeek(now, WEEK_OPTS) }),
  },
  {
    key: 'last_7_days',
    label: '7 วันที่แล้ว',
    getValue: (now = new Date()) => ({ from: subDays(startOfDay(now), 6), to: startOfDay(now) }),
  },
  {
    key: 'last_30_days',
    label: '30 วันที่แล้ว',
    getValue: (now = new Date()) => ({ from: subDays(startOfDay(now), 29), to: startOfDay(now) }),
  },
  {
    key: 'last_90_days',
    label: '90 วันที่แล้ว',
    getValue: (now = new Date()) => ({ from: subDays(startOfDay(now), 89), to: startOfDay(now) }),
  },
  {
    key: 'this_month',
    label: 'เดือนนี้',
    getValue: (now = new Date()) => ({ from: startOfMonth(now), to: endOfMonth(now) }),
  },
  {
    key: 'last_month',
    label: 'เดือนที่แล้ว',
    getValue: (now = new Date()) => { const pm = subMonths(now, 1); return { from: startOfMonth(pm), to: endOfMonth(pm) }; },
  },
  {
    key: 'this_year',
    label: 'ปีนี้',
    getValue: (now = new Date()) => ({ from: startOfYear(now), to: endOfYear(now) }),
  },
  {
    key: 'last_year',
    label: 'ปีที่แล้ว',
    getValue: (now = new Date()) => { const py = subYears(now, 1); return { from: startOfYear(py), to: endOfYear(py) }; },
  },
];

/** Shortcuts shown beside the calendar: 7 so the list is as tall as the two months + OK button.
 *  The rest of the registry still works with getDateRangePreset(). */
export const PICKER_PRESET_KEYS: DateRangePreset[] = ['today', 'last_7_days', 'last_30_days', 'last_90_days', 'this_month', 'last_month', 'this_year'];
export const PICKER_PRESETS: DateRangePresetDef[] = DATE_RANGE_PRESETS.filter(p => PICKER_PRESET_KEYS.includes(p.key));

export function getDateRangePreset(key: DateRangePreset, now?: Date): { from: Date; to: Date } {
  const preset = DATE_RANGE_PRESETS.find(p => p.key === key);
  if (!preset) throw new Error(`Unknown date range preset "${key}"`);
  return preset.getValue(now);
}
