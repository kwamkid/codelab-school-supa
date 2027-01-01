// Languages of the app: list, labels and cookie name as in aoo-techstack/i18n/I18N.md. No imports, safe everywhere.

export const LOCALES = ['th', 'en', 'zh'] as const
export type Locale = (typeof LOCALES)[number]

/** Shared with the other aoo apps. */
export const LOCALE_COOKIE = 'aoo-locale'

/** Written in the language itself, never translated. */
export const LOCALE_LABEL: Record<Locale, string> = { th: 'ไทย', en: 'English', zh: '中文' }
/** For <html lang> and Intl. */
export const LOCALE_TAG: Record<Locale, string> = { th: 'th', en: 'en-GB', zh: 'zh-Hans' }
