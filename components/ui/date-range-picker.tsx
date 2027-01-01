"use client"

import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { Tooltip } from "@/components/ui/tooltip"
import DatePickerCore, { DatePickerMulti, type DateValueType } from "@/components/ui/date-picker-core"
import { LOCALE_TAG } from '@/lib/i18n/config'
import { shownIn, tr } from '@/lib/i18n/core'

// Central date picker. range/single render the aoo-techstack picker (date-picker-core.tsx: 2 months +
// shortcuts on desktop, bottom sheet on phone, Buddhist year); multiple = DatePickerMulti (same look).
// API is unchanged so every page gets the new look.

/** "9 พ.ย. 69" — same short Thai date the rest of the app shows */
const thaiShort = (d: Date) =>
  // Chinese in digits (2031/6/30): 2031年6月30日 does not fit half a phone
  shownIn() === "zh" ? `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}` : d.toLocaleDateString(shownIn() === "th" ? "th-TH" : LOCALE_TAG[shownIn()], { day: "numeric", month: "short", year: shownIn() === "th" ? "2-digit" : "numeric" })

function toDateStr(d: Date | string | null | undefined): string {
  if (!d) return ""
  if (typeof d === "string") return d.slice(0, 10)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/** Convert date string "YYYY-MM-DD" to Date object safely. Returns null if invalid. */
function toDate(s: string | null | undefined): Date | null {
  if (!s) return null
  const d = new Date(s + "T00:00:00")
  return isNaN(d.getTime()) ? null : d
}

// --- Range mode props (default) ---
interface DateRangePickerRangeProps {
  mode?: "range"
  value?: { from?: string; to?: string }
  onChange: (range: { from: string; to: string } | undefined) => void
  placeholder?: string
  className?: string
  minDate?: Date
  maxDate?: Date
  disabled?: boolean
  popoverDirection?: "up" | "down"
  /** false = no "วันนี้ / 7 วันที่แล้ว …" column (future ranges like hotel stays, trip dates) */
  showShortcuts?: boolean
}

// --- Single date mode props ---
interface DateRangePickerSingleProps {
  mode: "single"
  value?: string
  onChange: (date: string | undefined) => void
  placeholder?: string
  className?: string
  minDate?: Date
  maxDate?: Date
  disabled?: boolean
  popoverDirection?: "up" | "down"
  /** Day navigation: ‹ [picker] › in ONE framed control (no × clear — a day view always has a day) */
  withStepper?: boolean
  /** with withStepper: a "วันนี้" segment at the left, disabled when the value is already today */
  withToday?: boolean
  /** with withStepper: a ⟳ segment at the right end of the same control (spins while `refreshing`) */
  onRefresh?: () => void
  refreshing?: boolean
}

// --- Multiple discrete dates mode props ---
interface DateRangePickerMultipleProps {
  mode: "multiple"
  /** Selected dates as "YYYY-MM-DD" strings (matches the other modes). */
  values?: string[]
  onChange: (dates: string[]) => void
  placeholder?: string
  className?: string
  minDate?: Date
  maxDate?: Date
  disabled?: boolean
  popoverDirection?: "up" | "down"
}

type DateRangePickerProps =
  | DateRangePickerRangeProps
  | DateRangePickerSingleProps
  | DateRangePickerMultipleProps

export function DateRangePicker(props: DateRangePickerProps) {
  const { placeholder, className, minDate, maxDate, disabled, popoverDirection } = props

  const now = new Date()

  if (props.mode === "multiple") {
    // --- Multiple discrete dates ---
    const sorted = (props.values || []).map(toDate).filter(Boolean).sort((a, b) => a!.getTime() - b!.getTime()) as Date[]

    return (
      <div className={cn("space-y-2", className)}>
        <DatePickerMulti
          values={props.values || []}
          onChange={props.onChange}
          placeholder={placeholder || tr('เลือกวันที่...')}
          minDate={minDate}
          maxDate={maxDate}
          disabled={disabled}
          popupDirection={popoverDirection}
        />

        {sorted.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {sorted.map((d) => (
              <span
                key={d.toISOString()}
                className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-sm"
              >
                {d.toLocaleDateString(shownIn() === "th" ? "th-TH" : LOCALE_TAG[shownIn()], { weekday: "short", day: "numeric", month: "short" })}
                <button
                  type="button"
                  onClick={() => props.onChange((props.values || []).filter((v) => v !== toDateStr(d)))}
                  className="opacity-60 hover:opacity-100"
                  aria-label={tr('เอาวันนี้ออก')}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (props.mode === "single") {
    // --- Single date mode ---
    const dateObj = toDate(props.value)
    const picker = (
      <div className={cn("w-full", props.withStepper ? "day-stepper-date [&>div]:h-full" : className)}>
        <DatePickerCore
          asSingle
          value={{ startDate: props.value || null, endDate: props.value || null }}
          onChange={(v) => props.onChange(toDateStr(v?.startDate as string | null) || undefined)}
          placeholder={placeholder || tr('เลือกวันที่')}
          displayFormat={thaiShort}
          minDate={minDate}
          maxDate={maxDate}
          disabled={disabled}
          popupDirection={popoverDirection}
          clearable={!props.withStepper}
          bare={props.withStepper}
        />
      </div>
    )

    if (!props.withStepper) return picker

    // ‹ [picker] › with prev/next-day stepping
    const shiftDay = (delta: number) => {
      const base = toDate(props.value) ?? new Date()
      base.setDate(base.getDate() + delta)
      props.onChange(toDateStr(base))
    }
    const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
    const cur = dateObj ?? startOfDay(now)
    const prevDay = new Date(cur); prevDay.setDate(prevDay.getDate() - 1)
    const nextDay = new Date(cur); nextDay.setDate(nextDay.getDate() + 1)
    const canPrev = !disabled && (!minDate || prevDay >= startOfDay(minDate))
    const canNext = !disabled && (!maxDate || nextDay <= startOfDay(maxDate))
    const todayStr = toDateStr(now)
    const onToday = props.value === todayStr

    // [● วันนี้  ‹  [📅 date]  ›] — look lives in globals.css (.day-stepper*)
    return (
      <div className={cn("day-stepper", className)}>
        {props.withToday && (
          <button
            type="button"
            onClick={() => props.onChange(todayStr)}
            disabled={disabled}
            data-on={onToday}
            className={cn("day-stepper-btn day-stepper-today", onToday && "pointer-events-none")}
          >
            {onToday && <span className="day-stepper-dot" />}
            {tr('วันนี้')}
          </button>
        )}
        <Tooltip label={tr('วันก่อนหน้า')}>
          <button type="button" onClick={() => shiftDay(-1)} disabled={!canPrev} className="day-stepper-btn day-stepper-arrow" aria-label={tr('วันก่อนหน้า')}>
            <ChevronLeft className="h-4 w-4" />
          </button>
        </Tooltip>
        {picker}
        <Tooltip label={tr('วันถัดไป')}>
          <button type="button" onClick={() => shiftDay(1)} disabled={!canNext} className="day-stepper-btn day-stepper-arrow" aria-label={tr('วันถัดไป')}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </Tooltip>
        {props.onRefresh && (
          <Tooltip label={tr('โหลดใหม่')}>
            <button type="button" onClick={props.onRefresh} disabled={disabled} className={cn("day-stepper-btn day-stepper-arrow", props.refreshing && "pointer-events-none")} aria-label={tr('โหลดใหม่')}>
              <RefreshCw className={cn("h-4 w-4", props.refreshing && "animate-spin")} />
            </button>
          </Tooltip>
        )}
      </div>
    )
  }

  // --- Range mode (default) ---
  return <RangePicker {...props} />
}

/** Range: the core reports every click (start first, then end); the page only hears complete ranges or a clear. */
function RangePicker({ value, onChange, placeholder, className, minDate, maxDate, disabled, popoverDirection, showShortcuts }: DateRangePickerRangeProps) {
  const [draft, setDraft] = useState<DateValueType>({ startDate: value?.from || null, endDate: value?.to || null })
  useEffect(() => {
    setDraft({ startDate: value?.from || null, endDate: value?.to || null })
  }, [value?.from, value?.to])

  const handleChange = (v: DateValueType) => {
    setDraft(v)
    const from = toDateStr(v?.startDate as string | null)
    const to = toDateStr(v?.endDate as string | null)
    if (from && to) onChange({ from, to })
    else if (!from && !to) onChange(undefined)
  }

  return (
    <div className={cn("w-full md:w-auto md:min-w-[280px]", className)}>
      <DatePickerCore
        value={draft}
        onChange={handleChange}
        placeholder={placeholder || tr('เลือกช่วงวันที่')}
        displayFormat={thaiShort}
        minDate={minDate}
        maxDate={maxDate}
        disabled={disabled}
        popupDirection={popoverDirection}
        showShortcuts={showShortcuts}
      />
    </div>
  )
}
