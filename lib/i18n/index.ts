// Words of the app in the chosen language. The Thai text in the code is the key: tr('บันทึก') · tr('{0} ชิ้น', n).
// en.ts and zh.ts hold the other languages; a text that is not there yet stays Thai, so pages can be done one by one.
// Plain functions, not hooks: label tables at the top of a file work too, because changing the language loads the page again.
// On the server everything stays Thai; the browser translates what the server says with `said()`.
// Check that nothing is missing: node scripts/check-i18n.mjs

import { setWords } from './core'
import { en } from './en'
import { zh } from './zh'

setWords({ en, zh })

export { dateTimeIn, locale, said, setLocale, tr } from './core'
export { LOCALE_TAG } from './config'
