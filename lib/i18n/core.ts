// The machinery behind lib/i18n. Shared components (components/ui) import THIS file: it carries no dictionaries, so pages
// that are not translated do not load them, and it stays Thai until a page brings lib/i18n in.

import { LOCALES, LOCALE_COOKIE, LOCALE_TAG, type Locale } from './config'

function read(): Locale {
  if (typeof document === 'undefined') return 'th'
  const found = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=(\\w+)`))?.[1]
  return LOCALES.find((l) => l === found) ?? 'th'
}

/** The language of this page load. */
export const locale: Locale = read()
let words: Record<string, string> | null = null
/** lib/i18n hands over the dictionaries. */
export function setWords(all: Partial<Record<Locale, Record<string, string>>>) {
  words = all[locale] ?? null
}

const fill = (text: string, values: unknown[]) => (values.length ? text.replace(/\{(\d)\}/g, (_, i) => String(values[+i] ?? '')) : text)

export function tr(thai: string, ...values: unknown[]): string {
  return fill(words?.[thai] ?? thai, values)
}

/** A message that comes from the server, already filled in: found as it is, or by its pattern ("เก็บได้ 50 โมเดล …"). */
export function said(message?: string | null): string {
  if (!message) return ''
  if (!words || words[message]) return words?.[message] ?? message
  for (const [thai, text] of Object.entries(words)) {
    if (!thai.includes('{0}')) continue
    const parts = thai.split(/\{\d\}/)
    // patterns that are mostly gaps would match anything
    if (parts.join('').length < 10) continue
    const m = message.match(new RegExp(`^${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`))
    if (m) return fill(text, m.slice(1))
  }
  return message
}

export function setLocale(next: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
  window.location.reload()
}

const clock = new Intl.DateTimeFormat(LOCALE_TAG[locale], { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
/** Date and time for the languages that do not use thaiDateTimeLabel. */
export const dateTimeIn = (iso: string) => clock.format(new Date(iso))
