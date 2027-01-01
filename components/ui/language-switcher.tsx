'use client'

// The one language button of the app (look and flags: aoo-techstack/i18n/I18N.md): a round flag → ไทย · English · 中文.
// Choosing a language loads the page again; `before` may save something first, or return false to stay (may be a promise: ask first).

import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { LOCALES, LOCALE_LABEL, type Locale } from '@/lib/i18n/config'
import { locale, setLocale, tr } from '@/lib/i18n/core'

// eslint-disable-next-line @next/next/no-img-element
const Flag = ({ of }: { of: Locale }) => <img src={`/flags/${of}.svg`} alt="" className="lang-flag" />

export function LanguageSwitcher({ before, className }: { before?: () => boolean | Promise<boolean>; className?: string }) {
  const choose = async (next: Locale) => {
    if (next !== locale && (await before?.()) !== false) setLocale(next)
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={className} aria-label={`${tr('เปลี่ยนภาษา')} · ${LOCALE_LABEL[locale]}`}><Flag of={locale} /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="lang-menu">
        {LOCALES.map((l) => (
          <DropdownMenuItem key={l} lang={l} className="lang-item" data-on={l === locale || undefined} onSelect={() => choose(l)}>
            <Flag of={l} /><span className="flex-1">{LOCALE_LABEL[l]}</span>{l === locale && <Check className="text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
