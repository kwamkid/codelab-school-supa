// The machinery behind lib/i18n. Shared components (components/ui) import THIS file: it carries no dictionaries, so pages
// that are not translated do not load them, and it stays Thai until a page brings lib/i18n in.

import { createElement, Fragment, type ReactNode } from 'react'
import { LOCALES, LOCALE_COOKIE, LOCALE_TAG, type Locale } from './config'

function read(): Locale {
  if (typeof document === 'undefined') return 'th'
  const found = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=(\\w+)`))?.[1]
  return LOCALES.find((l) => l === found) ?? 'th'
}

/** The language of this page load. */
export const locale: Locale = read()
let words: Record<string, string> | null = null
/**
 * Is the page that is open a translated one? The back office is a single page app: someone who used the builder in English
 * and goes on to a Thai page must get Thai dates and Thai shared components there. On when a dictionary arrives,
 * then usePageLanguage() turns it on and off as pages open and close.
 */
let open = false
export const setPageOpen = (on: boolean) => { open = on }
const now = () => (open ? words : null)
/** An area hands over its dictionaries (lib/i18n/index.ts, lib/i18n/parent.ts). Areas add up. */
export function setWords(all: Partial<Record<Locale, Record<string, string>>>) {
  const mine = all[locale]
  if (mine) words = { ...words, ...mine }
  open = true
}
/** The same, from a table that writes each Thai text once: thai → [English, Chinese]. */
export function setWordTable(table: Record<string, readonly [string, string]>) {
  const at = { th: null, en: 0, zh: 1 }[locale] as 0 | 1 | null
  if (at !== null) words = { ...words, ...Object.fromEntries(Object.entries(table).map(([thai, t]) => [thai, t[at]])) }
  open = true
}

/** The language this page is shown in now: Thai on the server and on pages that are not translated (dates, numbers). */
export const shownIn = (): Locale => (now() ? locale : 'th')

/** Run something in Thai whatever the language is: messages that the school's staff will read. */
export function inThai<T>(make: () => T): T {
  const keep = words
  words = null
  try { return make() } finally { words = keep }
}
/** A message a parent sends to the school: in their language, with the Thai under it for the staff. */
export function forStaff(make: () => string): string {
  return shownIn() === 'th' ? make() : `${make()}\n\n${inThai(make)}`
}

/** English only: {0~lesson~lessons} = the word for 1 · the word for the rest */
const plural = (text: string, values: unknown[]) => text.replace(/\{(\d)~([^~}]*)~([^}]*)\}/g, (_, i, one, more) => (String(values[+i]) === '1' ? one : more))
const fill = (text: string, values: unknown[]) => (values.length ? plural(text, values).replace(/\{(\d)\}/g, (_, i) => String(values[+i] ?? '')) : text)

export function tr(thai: string, ...values: unknown[]): string {
  return fill(now()?.[thai] ?? thai, values)
}

/** One sentence with something bold in it: trn('แก้ได้ถึง {0} เท่านั้น', <b>…</b>) */
export function trn(thai: string, ...nodes: ReactNode[]): ReactNode {
  return plural(now()?.[thai] ?? thai, nodes).split(/(\{\d\})/).map((part, i) => createElement(Fragment, { key: i }, /^\{\d\}$/.test(part) ? nodes[+part[1]] : part))
}

/** A message that comes from the server, already filled in: found as it is, or by its pattern ("เก็บได้ 50 โมเดล …"). */
export function said(message?: string | null): string {
  if (!message) return ''
  const mine = now()
  if (!mine || mine[message]) return mine?.[message] ?? message
  for (const [thai, text] of Object.entries(mine)) {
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
