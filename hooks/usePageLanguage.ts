'use client'

import { useEffect } from 'react'
import { LOCALE_TAG } from '@/lib/i18n/config'
import { locale } from '@/lib/i18n/core'

/** For a page that is translated: <html lang> says so while it is open (right Chinese letter shapes, screen readers). */
export function usePageLanguage() {
  useEffect(() => {
    document.documentElement.lang = LOCALE_TAG[locale]
    return () => { document.documentElement.lang = 'th' }
  }, [])
}
