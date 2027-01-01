// Words of the parent app (LIFF) and of the forms it shares with the back office. Same use as lib/i18n (tr, trn, said …);
// a second door so that a parent's phone does not load the words of the 3D builder.
// The shared forms stay Thai in the back office and on /team: only an address under /liff brings the words in.

import { setWordTable } from './core'
import { PARENT_WORDS } from './words-parent'
import { SHARED_WORDS } from './words-shared'

if (typeof window !== 'undefined' && window.location.pathname.startsWith('/liff')) {
  setWordTable(SHARED_WORDS)
  setWordTable(PARENT_WORDS)
}

export { dateTimeIn, forStaff, inThai, locale, said, setLocale, shownIn, tr, trn } from './core'
export { LOCALE_TAG } from './config'
