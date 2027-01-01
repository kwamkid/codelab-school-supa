'use client'

import { useEffect } from 'react'
import { LOCALE_TAG } from '@/lib/i18n/config'
import { locale, setPageOpen } from '@/lib/i18n/core'

/** For a page that is translated: <html lang> says so while it is open (right Chinese letter shapes, screen readers)
 *  and the shared components and dates follow the language. Call it at the top of the page, before its children are drawn. */
export function usePageLanguage() {
  setPageOpen(true)
  useEffect(() => {
    setPageOpen(true)
    document.documentElement.lang = LOCALE_TAG[locale]
    return () => { setPageOpen(false); document.documentElement.lang = 'th' }
  }, [])
}
