'use client';

// Core of the central DateRangePicker — ported from aoo-techstack/ui/templates/date-range-picker.tsx (2026-12-08).
// Pages use components/ui/date-range-picker.tsx (keeps the codelab API); don't import this directly.

/* DateRangePicker — ช่องเลือกวัน / ช่วงวันที่ (aoo-techstack/ui/DATE-RANGE-PICKER.md)
 * ต้นทาง: aoocommerce `components/ui/DateRangePicker.tsx`
 *
 *  - โหมดช่วง (default) · โหมดวันเดียว (`asSingle`)
 *  - เดสก์ท็อป: ปฏิทิน 2 เดือนข้างกัน + คอลัมน์ปุ่มลัดซ้าย · มือถือ: 1 เดือน + ปุ่มลัดเป็นแถวชิปเลื่อนได้
 *  - วาดที่ body เสมอ (FloatingPanel) — การ์ด/โมดัลตัดไม่ได้ · พลิกขึ้นเองเมื่อข้างล่างไม่พอ ·
 *    จอ < 640px = แผ่นล่างจอ
 *  - ปี พ.ศ. ในหัวปฏิทิน/ตัวเลือกปีเมื่อ locale ไทย (`buddhistYear`)
 *  - สีเน้นจาก `accentColor` (ค่าใดก็ได้ที่ CSS รับ เช่น `var(--brand)`) → ตัวแปร --dp-accent*
 *  - ข้อความทั้งหมดผ่าน `labels` (default ไทย) — ไม่พึ่ง next-intl
 *
 * deps: react-day-picker ^9 · date-fns ^4 · lucide-react · ./floating-panel · ./date-range-presets
 *
 * <DateRangePicker value={range} onChange={setRange} />                       // ช่วง
 * <DateRangePicker asSingle value={{ startDate: d, endDate: d }} onChange={…} /> // วันเดียว
 * ค่า = { startDate, endDate } เป็นสตริง 'yyyy-MM-dd' (เวลาท้องถิ่น) หรือ null
 */

import { useRef, useState, useEffect, useCallback, useMemo, type CSSProperties, type ReactNode } from 'react';
import { DayPicker, type DateRange } from 'react-day-picker';
import { format, isValid, isSameDay, isLastDayOfMonth, addMonths, subMonths, parseISO } from 'date-fns';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import FloatingPanel from '@/components/ui/floating-panel';
import { PICKER_PRESETS, type DateRangePreset, type DateRangePresetDef } from '@/lib/date-range-presets';
import { LOCALE_TAG } from '@/lib/i18n/config';
import { shownIn, tr } from '@/lib/i18n/core';

export type DateValueType = {
  startDate: Date | string | null;
  endDate: Date | string | null;
} | null;

export interface DateRangePickerLabels {
  placeholder: string;
  cancel: string;
  ok: string;
  clear: string;
  prevMonth: string;
  nextMonth: string;
  /** ป้ายปุ่มลัดต่อ key — ไม่ส่ง = ใช้ `label` ไทยในทะเบียน */
  presets?: Partial<Record<DateRangePreset, string>>;
}

export const DEFAULT_DATE_RANGE_LABELS: DateRangePickerLabels = {
  placeholder: 'เลือกวันที่',
  cancel: 'ยกเลิก',
  ok: 'ตกลง',
  clear: 'ล้างวันที่',
  prevMonth: 'เดือนก่อนหน้า',
  nextMonth: 'เดือนถัดไป',
};
/** In the language of the page (lib/i18n), read when the picker is drawn */
const defaultLabels = (): DateRangePickerLabels =>
  Object.fromEntries(Object.entries(DEFAULT_DATE_RANGE_LABELS).map(([k, v]) => [k, typeof v === 'string' ? tr(v) : v])) as unknown as DateRangePickerLabels;
const pickerLocale = () => (shownIn() === 'th' ? 'th-TH' : LOCALE_TAG[shownIn()]);

export interface DateRangePickerProps {
  value: DateValueType;
  onChange: (value: DateValueType) => void;
  /** เลือกวันเดียว (ส่งกลับ startDate = endDate) */
  asSingle?: boolean;
  /** false = เหมือน asSingle (ชื่อเดิมจาก react-tailwindcss-datepicker) */
  useRange?: boolean;
  /** ปุ่มลัด (วันนี้ · เดือนนี้ …) — โหมดช่วงเท่านั้น */
  showShortcuts?: boolean;
  /** ปุ่มลัดชุดอื่น/เรียงใหม่ — default ทะเบียนกลางทั้งหมด */
  presets?: DateRangePresetDef[];
  /** แถบ ยกเลิก/ตกลง — false = เลือกวันจบแล้วปิดทันที */
  showFooter?: boolean;
  placeholder?: string;
  /**
   * รูปแบบข้อความในช่อง: ไม่ส่ง = dd/MM/yyyy (ปี ค.ศ.) · 'short' = "5 ม.ค." · 'weekday' = "จ. 12 ต.ค. 2569"
   * · ฟังก์ชัน = จัดเอง
   */
  displayFormat?: 'short' | 'weekday' | ((d: Date) => string);
  disabled?: boolean;
  readOnly?: boolean;
  /** ด้านที่อยากให้เปิด — ไม่พอแล้วพลิกเองเสมอ · มือถือเป็นแผ่นล่างจอ */
  popupDirection?: 'down' | 'up';
  popupAlign?: 'left' | 'right';
  minDate?: Date;
  maxDate?: Date;
  /** วันในสัปดาห์ที่เลือกไม่ได้ (0=อาทิตย์ … 6=เสาร์) เช่นร้านหยุดวันอาทิตย์ = [0] */
  disabledDaysOfWeek?: number[];
  /** วันแรกของสัปดาห์ในปฏิทิน (0=อาทิตย์ default · 1=จันทร์) */
  weekStartsOn?: 0 | 1;
  /** สีเน้น (วันที่เลือก · วงแหวนวันนี้ · hover · แถบช่วง) — default amber `#f59e0b` */
  accentColor?: string;
  /** ตัวแปร CSS ที่ต้องพกไปกล่องที่ portal ไป body (เช่น ['--brand'] ถ้า accentColor="var(--brand)") */
  inheritVars?: readonly string[];
  /** BCP-47 locale ของชื่อเดือน/วัน — default 'th-TH' */
  locale?: string;
  /** แสดงปี พ.ศ. (+543) — default = locale ขึ้นต้นด้วย 'th' */
  buddhistYear?: boolean;
  labels?: Partial<DateRangePickerLabels>;
  /** ขนาดช่อง — 'sm' 32px (ในตาราง) · 'md' 42px (default = ช่องกรอกทั่วไป) */
  size?: 'sm' | 'md';
  /** แทนช่องด้วยปุ่มของตัวเอง (เช่นไอคอนข้าง dropdown) */
  trigger?: ReactNode;
  triggerClassName?: string;
  triggerLabel?: string;
  /** false = no × clear button (e.g. day navigation, where "no date" makes no sense) */
  clearable?: boolean;
  /** no own border/background — the field sits inside a framed group (DateRangePicker withStepper) */
  bare?: boolean;
  className?: string;
}

/* ───────── helpers ───────── */

/** 'yyyy-MM-dd' อ่านเป็นเวลาท้องถิ่น (new Date('2026-01-05') = UTC → โซนเวลาติดลบเลื่อนไปวันก่อน) */
function toDate(v: Date | string | null | undefined): Date | undefined {
  if (!v) return undefined;
  if (v instanceof Date) return isValid(v) ? v : undefined;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? parseISO(v) : new Date(v);
  return isValid(d) ? d : undefined;
}

function toISO(d: Date | undefined): string | null {
  return d ? format(d, 'yyyy-MM-dd') : null;
}

/** Intl ที่คุมปฏิทิน: ไทย + buddhistYear = ปฏิทินพุทธ (ค่าเริ่มของ th-TH) · อื่น ๆ = gregory */
function intl(d: Date, opts: Intl.DateTimeFormatOptions, locale: string, buddhist: boolean): string {
  const isThai = locale.toLowerCase().startsWith('th');
  const calendar = isThai && buddhist ? undefined : 'gregory';
  return d.toLocaleDateString(locale, calendar ? { ...opts, calendar } : opts);
}

type ViewMode = 'calendar' | 'months' | 'years';

/* DayPicker classNames — 2 ชั้นต่อวัน: <td> ถือ "แถบช่วง" · <button> ข้างในเป็นวงกลมเสมอ
 * (เลือก · hover · วันนี้) → hover ไม่วาดรูปทรงอื่นทับวันที่เลือก
 * สีสถานะยิงที่ปุ่มด้วย `!` — สีตัวอักษรของปุ่มเองชนะสีที่สืบทอดจาก <td> เสมอ */
const DAY_FILLED = '[&>button]:!bg-[var(--dp-accent)] [&>button]:!text-white [&>button]:font-semibold [&>button:hover]:!bg-[var(--dp-accent-strong)]';
const DAY_MUTED = '[&>button]:!text-gray-300 dark:[&>button]:!text-slate-600';

const BASE_CLASSES = {
  months: '',
  month: '',
  month_caption: 'hidden',
  nav: 'hidden',
  month_grid: 'w-full border-collapse',
  weekdays: '',
  weekday: 'w-10 pb-2 text-center text-sm font-semibold text-gray-400 dark:text-slate-500',
  week: '',
  day: 'p-0 text-center',
  day_button: 'h-10 w-10 rounded-full text-base text-gray-700 transition-colors hover:bg-[var(--dp-accent-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)] dark:text-slate-300',
  // ⛔ วันนี้ห้ามตั้งสีตัวอักษรเอง — วันนี้ที่ถูกเลือกด้วยจะเป็นตัวสีเน้นบนพื้นสีเน้น อ่านไม่ออก
  today: 'font-bold [&>button]:ring-1 [&>button]:ring-inset [&>button]:ring-[var(--dp-accent)]',
  outside: DAY_MUTED,
  disabled: `${DAY_MUTED} [&>button]:cursor-not-allowed [&>button:hover]:!bg-transparent`,
};
const SINGLE_CLASSES = { ...BASE_CLASSES, selected: DAY_FILLED };

/* แถบช่วงมาจาก modifiers ของเราเอง (ไม่ใช่ range_start/range_end ของ DayPicker) เพื่อพรีวิววันจบตามเมาส์ได้ */
const RANGE_MODIFIER_CLASSES = {
  rangeMiddle: 'bg-[var(--dp-accent-soft)] [&>button:hover]:bg-[var(--dp-accent-soft2)]',
  // วันเริ่ม/จบมีแถบครึ่งเดียว — แถบเริ่ม/จบที่กลางวงกลม
  rangeFrom: 'bg-[linear-gradient(to_right,transparent_50%,var(--dp-accent-soft)_50%)]',
  rangeTo: 'bg-[linear-gradient(to_left,transparent_50%,var(--dp-accent-soft)_50%)]',
  // ขอบแถบมนตรงที่ขึ้นสัปดาห์ใหม่/เดือนใหม่
  bandCapLeft: 'rounded-l-full',
  bandCapRight: 'rounded-r-full',
  rangeEndpoint: DAY_FILLED,
  rangePreviewEnd: '[&>button]:!bg-[var(--dp-accent-soft2)] [&>button]:!text-gray-900 dark:[&>button]:!text-white',
  hidden: 'invisible',
};

const NAV_BTN = 'rounded-lg p-1 transition-colors hover:bg-gray-100 dark:hover:bg-slate-700';
const HEAD_BTN = 'rounded-lg px-2 py-1 text-base font-bold text-gray-800 transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-slate-700';

export default function DatePickerCore({
  value,
  onChange,
  asSingle = false,
  useRange = true,
  showShortcuts = true,
  presets = PICKER_PRESETS,
  showFooter = true,
  placeholder,
  displayFormat,
  disabled = false,
  readOnly = false,
  popupDirection,
  popupAlign = 'left',
  minDate,
  maxDate,
  disabledDaysOfWeek,
  weekStartsOn = 0,
  accentColor,
  inheritVars,
  locale = pickerLocale(),
  buddhistYear,
  labels: labelsProp,
  size = 'md',
  trigger,
  triggerClassName,
  triggerLabel,
  clearable = true,
  bare = false,
  className = '',
}: DateRangePickerProps) {
  const L = { ...defaultLabels(), ...labelsProp };
  const buddhist = buddhistYear ?? locale.toLowerCase().startsWith('th');
  const yearOffset = buddhist ? 543 : 0;

  const accentVars = {
    '--dp-accent': accentColor || 'hsl(var(--primary))',
    '--dp-accent-strong': 'color-mix(in srgb, var(--dp-accent) 85%, black)',
    '--dp-accent-soft': 'color-mix(in srgb, var(--dp-accent) 14%, transparent)',
    '--dp-accent-soft2': 'color-mix(in srgb, var(--dp-accent) 28%, transparent)',
  } as CSSProperties;

  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('calendar');
  const [displayMonth, setDisplayMonth] = useState<Date>(() => new Date());
  const [yearPageStart, setYearPageStart] = useState(() => Math.floor(new Date().getFullYear() / 12) * 12);
  /** ตัวเลือกเดือน/ปีกำลังตั้งให้ปฏิทินฝั่งไหน (เดสก์ท็อปมี 2 ฝั่ง) */
  const [pickerSide, setPickerSide] = useState<'left' | 'right'>('left');
  const isSingle = asSingle || !useRange;

  const monthName = (i: number, style: 'long' | 'short') => intl(new Date(2000, i, 1), { month: style }, locale, buddhist);
  const weekdayLabel = (d: Date) => {
    const thai = locale.toLowerCase().startsWith('th'); const s = intl(d, { weekday: thai ? 'narrow' : 'short' }, locale, buddhist).replace(/\.$/, '');
    return locale.toLowerCase().startsWith('th') ? s : s.toUpperCase();
  };
  const formatters = { formatWeekdayName: weekdayLabel };

  const formatDisplay = (d: Date | undefined): string => {
    if (!d) return '';
    if (typeof displayFormat === 'function') return displayFormat(d);
    if (displayFormat === 'weekday') return intl(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, locale, buddhist);
    if (displayFormat === 'short') return intl(d, { day: 'numeric', month: 'short' }, locale, buddhist);
    return format(d, 'dd/MM/yyyy');
  };

  const disabledDays = useMemo(() => {
    const rules: Array<{ before: Date } | { after: Date } | { dayOfWeek: number[] }> = [];
    if (minDate) rules.push({ before: minDate });
    if (maxDate) rules.push({ after: maxDate });
    if (disabledDaysOfWeek?.length) rules.push({ dayOfWeek: disabledDaysOfWeek });
    return rules.length ? rules : undefined;
  }, [minDate, maxDate, disabledDaysOfWeek]);

  const startDate = useMemo(() => toDate(value?.startDate), [value?.startDate]);
  const endDate = useMemo(() => toDate(value?.endDate), [value?.endDate]);

  // 'idle' = ว่าง/ครบช่วงแล้ว · 'start_picked' = เลือกวันเริ่มแล้ว รอวันจบ
  const [phase, setPhase] = useState<'idle' | 'start_picked'>('idle');
  const [hoverDate, setHoverDate] = useState<Date | null>(null);
  const handleDayHover = useCallback((day: Date) => {
    if (phase === 'start_picked') setHoverDate(day);
  }, [phase]);

  const rangeModifiers = useMemo(() => {
    if (isSingle || !startDate) return undefined;
    const preview = phase === 'start_picked' && hoverDate && !isSameDay(hoverDate, startDate) ? hoverDate : null;
    const other = preview ?? endDate;
    if (!other || isSameDay(other, startDate)) return { rangeEndpoint: startDate };
    // กดก่อนวันเริ่ม = สลับให้ (handleDayClick) — พรีวิวแบบเดียวกัน
    const [from, to] = other < startDate ? [other, startDate] : [startDate, other];
    const lastDow = (weekStartsOn + 6) % 7;
    return {
      rangeEndpoint: preview ? startDate : [from, to],
      rangePreviewEnd: preview ?? [],
      rangeFrom: from,
      rangeTo: to,
      rangeMiddle: { after: from, before: to },
      bandCapLeft: (d: Date) => d.getDay() === weekStartsOn || d.getDate() === 1,
      bandCapRight: (d: Date) => d.getDay() === lastDow || isLastDayOfMonth(d),
    };
  }, [isSingle, startDate, endDate, phase, hoverDate, weekStartsOn]);

  const rightMonth = useMemo(() => addMonths(displayMonth, 1), [displayMonth]);

  const close = useCallback(() => {
    setOpen(false);
    setViewMode('calendar');
  }, []);

  useEffect(() => {
    if (startDate) setDisplayMonth(startDate);
  }, [startDate]);

  const handleSingleSelect = useCallback((date: Date | undefined) => {
    if (!date) return;
    const iso = toISO(date);
    onChange({ startDate: iso, endDate: iso });
    close();
  }, [onChange, close]);

  // คุมการเลือกช่วงเองทั้งหมดผ่าน onDayClick — onSelect ของ DayPicker ไม่ใช้
  const handleDayClick = useCallback((day: Date) => {
    if (phase === 'idle') {
      onChange({ startDate: toISO(day), endDate: null });
      setPhase('start_picked');
      return;
    }
    if (startDate && day < startDate) onChange({ startDate: toISO(day), endDate: toISO(startDate) });
    else onChange({ startDate: toISO(startDate ?? day), endDate: toISO(day) });
    setPhase('idle');
    if (!showFooter) close();
  }, [phase, startDate, onChange, showFooter, close]);

  const noop = useCallback(() => {}, []);

  const handleShortcut = useCallback((s: DateRangePresetDef) => {
    const { from, to } = s.getValue();
    onChange({ startDate: toISO(from), endDate: toISO(to) });
    setPhase('idle');
    close();
  }, [onChange, close]);

  const handleClear = useCallback((e: React.SyntheticEvent) => {
    e.stopPropagation();
    onChange({ startDate: null, endDate: null });
    setPhase('idle');
  }, [onChange]);

  const handleMonthPick = (monthIndex: number) => {
    // ฝั่งขวา: ตั้งให้ "ปฏิทินขวา" เป็นเดือนที่เลือก
    const offset = pickerSide === 'right' ? -1 : 0;
    setDisplayMonth(new Date(displayMonth.getFullYear(), monthIndex + offset, 1));
    setViewMode('calendar');
  };
  const handleYearPick = (year: number) => {
    setDisplayMonth(new Date(year, displayMonth.getMonth(), 1));
    setViewMode('months');
  };

  const displayText = !startDate
    ? ''
    : isSingle
      ? formatDisplay(startDate)
      : `${formatDisplay(startDate)} – ${endDate ? formatDisplay(endDate) : ''}`;

  const selectedRange = startDate ? ({ from: startDate, to: endDate } as DateRange) : undefined;

  const toggle = () => {
    if (disabled || readOnly) return;
    if (!open) setPhase('idle');
    setOpen(!open);
  };

  // เรียกเป็นฟังก์ชัน ไม่ใช่ <Component/> — ประกาศ component ในตัว render จะ remount ทุกครั้ง
  function renderHeader(month: Date, side: 'left' | 'right', opts: { prev?: boolean; next?: boolean; onPrev?: () => void; onNext?: () => void }) {
    const { prev = true, next = true, onPrev, onNext } = opts;
    return (
      <div className="mb-2 flex items-center justify-between">
        {prev ? (
          <button type="button" onClick={onPrev} aria-label={L.prevMonth} className={NAV_BTN}>
            <ChevronLeft className="h-5 w-5 text-gray-500" />
          </button>
        ) : <div className="w-7" />}
        <div className="flex items-center gap-1">
          <button type="button" className={HEAD_BTN}
            onClick={() => { setPickerSide(side); setViewMode(viewMode === 'months' ? 'calendar' : 'months'); }}>
            {monthName(month.getMonth(), 'long')}
          </button>
          <button type="button" className={HEAD_BTN}
            onClick={() => { setPickerSide(side); setViewMode(viewMode === 'years' ? 'calendar' : 'years'); setYearPageStart(Math.floor(month.getFullYear() / 12) * 12); }}>
            {month.getFullYear() + yearOffset}
          </button>
        </div>
        {next ? (
          <button type="button" onClick={onNext} aria-label={L.nextMonth} className={NAV_BTN}>
            <ChevronRight className="h-5 w-5 text-gray-500" />
          </button>
        ) : <div className="w-7" />}
      </div>
    );
  }

  /** ปุ่มก่อน/ถัดไปของปฏิทินเดี่ยว: โหมดปฏิทิน = เลื่อนเดือน · โหมดปี = เลื่อนหน้าละ 12 ปี */
  const stepPrev = () => {
    if (viewMode === 'calendar') setDisplayMonth(subMonths(displayMonth, 1));
    else if (viewMode === 'years') setYearPageStart(p => p - 12);
  };
  const stepNext = () => {
    if (viewMode === 'calendar') setDisplayMonth(addMonths(displayMonth, 1));
    else if (viewMode === 'years') setYearPageStart(p => p + 12);
  };

  function renderMonthYearGrid() {
    const target = pickerSide === 'right' ? rightMonth : displayMonth;
    const cell = (active: boolean) =>
      `rounded-lg py-3 text-base font-bold transition-colors ${active
        ? 'bg-[var(--dp-accent)] text-white'
        : 'text-gray-700 hover:bg-[var(--dp-accent-soft)] dark:text-slate-300'}`;
    if (viewMode === 'months') {
      return (
        <div className="grid w-[280px] grid-cols-3 gap-2 py-2">
          {Array.from({ length: 12 }, (_, i) => (
            <button key={i} type="button" onClick={() => handleMonthPick(i)} className={cell(target.getMonth() === i)}>
              {monthName(i, 'short')}
            </button>
          ))}
        </div>
      );
    }
    return (
      <div className="grid w-[280px] grid-cols-3 gap-2 py-2">
        {Array.from({ length: 12 }, (_, i) => yearPageStart + i).map(year => (
          <button key={year} type="button" onClick={() => handleYearPick(year)} className={cell(target.getFullYear() === year)}>
            {year + yearOffset}
          </button>
        ))}
      </div>
    );
  }

  const rangePickerProps = {
    mode: 'range' as const,
    selected: selectedRange,
    onSelect: noop,
    onDayClick: handleDayClick,
    onDayMouseEnter: handleDayHover,
    formatters,
    hideNavigation: true,
    showOutsideDays: false,
    weekStartsOn,
    disabled: disabledDays,
    classNames: BASE_CLASSES,
    modifiers: rangeModifiers,
    modifiersClassNames: RANGE_MODIFIER_CLASSES,
  };

  return (
    <div ref={containerRef} className={`relative ${className}`} style={accentVars}>
      {trigger ? (
        <button type="button" aria-label={triggerLabel} onClick={toggle} className={triggerClassName}>
          {trigger}
        </button>
      ) : (
        <button
          type="button"
          onClick={toggle}
          className={`flex w-full items-center gap-2 text-left text-base font-normal transition-colors ${
            bare ? 'h-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40' : 'rounded-md border border-input bg-background dark:border-slate-500 dark:bg-slate-700'
          } ${
            bare ? 'px-3' : size === 'sm' ? 'h-9 px-2.5' : 'h-11 px-3'
          } ${
            bare
              ? open ? 'bg-gray-100 dark:bg-slate-700' : 'hover:bg-gray-100 dark:hover:bg-slate-700'
              : open ? 'border-transparent ring-2 ring-[var(--dp-accent)]' : 'hover:border-gray-400 dark:hover:border-slate-400'
          } ${
            disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
          }`}
        >
          <Calendar className={`h-4 w-4 flex-shrink-0 ${readOnly ? 'text-gray-400 dark:text-slate-500' : 'text-[var(--dp-accent)]'}`} />
          {displayText ? (
            <span className={`flex-1 truncate ${readOnly ? 'text-gray-400 dark:text-slate-500' : 'text-gray-900 dark:text-white'}`}>{displayText}</span>
          ) : (
            <span className="flex-1 truncate text-gray-400 dark:text-slate-400">{placeholder || L.placeholder}</span>
          )}
          {clearable && startDate && !disabled && !readOnly && (
            // span ไม่ใช่ button — ปุ่มซ้อนปุ่มผิด HTML
            <span
              role="button"
              tabIndex={-1}
              aria-label={L.clear}
              onClick={handleClear}
              className="flex-shrink-0 rounded p-0.5 transition-colors hover:bg-gray-100 dark:hover:bg-slate-600"
            >
              <X className="h-4 w-4 text-gray-400" />
            </span>
          )}
        </button>
      )}

      <FloatingPanel
        open={open}
        anchorRef={containerRef}
        onDismiss={close}
        placement={popupDirection === 'up' ? 'top' : 'bottom'}
        align={popupAlign === 'right' ? 'end' : 'start'}
        mobileSheet
        stopPropagation={false}
        inheritVars={inheritVars}
        style={accentVars}
        className="rounded-xl border border-gray-200 bg-white shadow-xl dark:border-slate-600 dark:bg-slate-800"
      >
        <div className="flex flex-col items-center md:flex-row md:items-stretch">
          {/* ปุ่มลัด — มือถือเป็นแถวชิปเหนือปฏิทิน · md+ เป็นคอลัมน์ซ้าย */}
          {showShortcuts && !isSingle && (
            <div className="flex gap-1 self-stretch overflow-x-auto border-b border-gray-100 px-2 py-2 dark:border-slate-700 md:w-36 md:flex-col md:gap-0 md:overflow-visible md:border-b-0 md:border-r md:px-0">
              {presets.map(s => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => handleShortcut(s)}
                  className="shrink-0 whitespace-nowrap rounded-full border border-gray-200 px-3 py-1.5 text-left text-sm text-gray-600 transition-colors hover:bg-[var(--dp-accent-soft)] hover:text-[var(--dp-accent-strong)] dark:border-slate-600 dark:text-slate-300 md:rounded-none md:border-0"
                >
                  {L.presets?.[s.key] ?? tr(s.label)}
                </button>
              ))}
            </div>
          )}

          <div className="p-3" onMouseLeave={() => setHoverDate(null)}>
            {isSingle ? (
              <>
                {renderHeader(displayMonth, 'left', { onPrev: stepPrev, onNext: stepNext })}
                {viewMode === 'calendar' ? (
                  <DayPicker
                    mode="single"
                    selected={startDate}
                    onSelect={handleSingleSelect}
                    month={displayMonth}
                    onMonthChange={setDisplayMonth}
                    formatters={formatters}
                    hideNavigation
                    weekStartsOn={weekStartsOn}
                    disabled={disabledDays}
                    classNames={SINGLE_CLASSES}
                  />
                ) : renderMonthYearGrid()}
              </>
            ) : (
              <>
                {/* มือถือ: ปฏิทินเดียว */}
                <div className="md:hidden">
                  {renderHeader(displayMonth, 'left', { onPrev: stepPrev, onNext: stepNext })}
                  {viewMode === 'calendar' ? (
                    <DayPicker {...rangePickerProps} month={displayMonth} onMonthChange={setDisplayMonth} />
                  ) : renderMonthYearGrid()}
                </div>

                {/* เดสก์ท็อป: 2 เดือนข้างกัน */}
                <div className="hidden md:block">
                  {viewMode === 'calendar' ? (
                    <div className="flex gap-4">
                      <div>
                        {renderHeader(displayMonth, 'left', { next: false, onPrev: () => setDisplayMonth(subMonths(displayMonth, 1)) })}
                        <DayPicker {...rangePickerProps} month={displayMonth} onMonthChange={setDisplayMonth} />
                      </div>
                      <div className="w-px bg-gray-100 dark:bg-slate-700" />
                      <div>
                        {renderHeader(rightMonth, 'right', { prev: false, onNext: () => setDisplayMonth(addMonths(displayMonth, 1)) })}
                        <DayPicker {...rangePickerProps} month={rightMonth} onMonthChange={m => setDisplayMonth(subMonths(m, 1))} />
                      </div>
                    </div>
                  ) : renderMonthYearGrid()}
                </div>
              </>
            )}

            {showFooter && !isSingle && (
              <div className="mt-2 flex items-center justify-end gap-2 border-t border-gray-100 pt-2 dark:border-slate-700">
                <button
                  type="button"
                  onClick={close}
                  className="rounded-lg px-4 py-2 text-base text-gray-600 transition-colors hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-slate-700"
                >
                  {L.cancel}
                </button>
                <button
                  type="button"
                  onClick={close}
                  disabled={!startDate || !endDate}
                  className="rounded-lg bg-[var(--dp-accent)] px-5 py-2 text-base font-medium text-white transition-colors hover:bg-[var(--dp-accent-strong)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {L.ok}
                </button>
              </div>
            )}
          </div>
        </div>
      </FloatingPanel>
    </div>
  );
}

/* ───────── Multiple discrete dates (codelab addition, 2026-12-08) ─────────
 * Same look as the range/single picker (trigger · FloatingPanel · Thai month + พ.ศ. header · round days).
 * Used by DateRangePicker mode="multiple" (VEX add-practice). Values are 'yyyy-MM-dd' strings. */
export interface DatePickerMultiProps {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  minDate?: Date;
  maxDate?: Date;
  popupDirection?: 'down' | 'up';
  accentColor?: string;
  locale?: string;
  className?: string;
}

export function DatePickerMulti({
  values, onChange, placeholder, disabled = false, minDate, maxDate, popupDirection,
  accentColor, locale = pickerLocale(), className = '',
}: DatePickerMultiProps) {
  const buddhist = locale.toLowerCase().startsWith('th');
  const accentVars = {
    '--dp-accent': accentColor || 'hsl(var(--primary))',
    '--dp-accent-strong': 'color-mix(in srgb, var(--dp-accent) 85%, black)',
    '--dp-accent-soft': 'color-mix(in srgb, var(--dp-accent) 14%, transparent)',
    '--dp-accent-soft2': 'color-mix(in srgb, var(--dp-accent) 28%, transparent)',
  } as CSSProperties;
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => values.map(v => toDate(v)).filter((d): d is Date => !!d), [values]);
  const [month, setMonth] = useState<Date>(() => selected[0] ?? new Date());
  const disabledDays = useMemo(() => {
    const rules: Array<{ before: Date } | { after: Date }> = [];
    if (minDate) rules.push({ before: minDate });
    if (maxDate) rules.push({ after: maxDate });
    return rules.length ? rules : undefined;
  }, [minDate, maxDate]);
  const weekdayLabel = (d: Date) => intl(d, { weekday: buddhist ? 'narrow' : 'short' }, locale, buddhist).replace(/\.$/, '');
  const monthLabel = intl(month, { month: 'long' }, locale, buddhist);

  return (
    <div ref={containerRef} className={`relative ${className}`} style={accentVars}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(o => !o)}
        className={`flex h-11 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-base transition-colors dark:border-slate-500 dark:bg-slate-700 ${
          open ? 'border-transparent ring-2 ring-[var(--dp-accent)]' : 'hover:border-gray-400'} ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
      >
        <Calendar className="h-4 w-4 flex-shrink-0 text-[var(--dp-accent)]" />
        {selected.length
          ? <span className="flex-1 truncate text-gray-900 dark:text-white">{tr('เลือกแล้ว {0} วัน', selected.length)}</span>
          : <span className="flex-1 truncate text-gray-400 dark:text-slate-400">{placeholder || tr('เลือกวันที่')}</span>}
      </button>
      <FloatingPanel
        open={open}
        anchorRef={containerRef}
        onDismiss={() => setOpen(false)}
        placement={popupDirection === 'up' ? 'top' : 'bottom'}
        mobileSheet
        stopPropagation={false}
        style={accentVars}
        className="rounded-xl border border-gray-200 bg-white shadow-xl dark:border-slate-600 dark:bg-slate-800"
      >
        <div className="p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setMonth(subMonths(month, 1))} aria-label={tr(DEFAULT_DATE_RANGE_LABELS.prevMonth)} className={NAV_BTN}>
              <ChevronLeft className="h-5 w-5 text-gray-500" />
            </button>
            <span className="px-2 py-1 text-base font-bold text-gray-800 dark:text-white">
              {monthLabel} {month.getFullYear() + (buddhist ? 543 : 0)}
            </span>
            <button type="button" onClick={() => setMonth(addMonths(month, 1))} aria-label={tr(DEFAULT_DATE_RANGE_LABELS.nextMonth)} className={NAV_BTN}>
              <ChevronRight className="h-5 w-5 text-gray-500" />
            </button>
          </div>
          <DayPicker
            mode="multiple"
            selected={selected}
            onSelect={(ds) => onChange((ds || []).map(d => toISO(d)!).sort())}
            month={month}
            onMonthChange={setMonth}
            formatters={{ formatWeekdayName: weekdayLabel }}
            hideNavigation
            disabled={disabledDays}
            classNames={SINGLE_CLASSES}
          />
          <div className="mt-2 flex items-center justify-end gap-2 border-t border-gray-100 pt-2 dark:border-slate-700">
            <button type="button" onClick={() => onChange([])} disabled={!selected.length}
              className="rounded-lg px-4 py-2 text-base text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700">
              {tr('ล้างทั้งหมด')}
            </button>
            <button type="button" onClick={() => setOpen(false)}
              className="rounded-lg bg-[var(--dp-accent)] px-5 py-2 text-base font-medium text-white transition-colors hover:bg-[var(--dp-accent-strong)]">
              {tr('ตกลง')}
            </button>
          </div>
        </div>
      </FloatingPanel>
    </div>
  );
}
