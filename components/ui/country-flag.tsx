// components/ui/country-flag.tsx
// Country registry + SVG flag icon (country-flag-icons, not emoji — emoji flags don't render on Windows).
// ONE place for countries: add a country = import its flag + one row in COUNTRIES.
// Only the listed flags are imported, so the bundle stays small (all 260 flags ≈ 300 KB).

import { AU, CA, CN, DE, GB, HK, ID, IN, JP, KH, KR, MO, MX, MY, NZ, PH, SA, SG, TH, TW, US, VN, AE } from 'country-flag-icons/react/3x2'
import type { FormSelectOption } from '@/components/ui/form-select'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n/core'

type FlagComponent = typeof CN

export const COUNTRIES: { code: string; name: string; Flag: FlagComponent }[] = [
  { code: 'CN', name: 'จีน', Flag: CN },
  { code: 'US', name: 'สหรัฐอเมริกา', Flag: US },
  { code: 'TW', name: 'ไต้หวัน', Flag: TW },
  { code: 'HK', name: 'ฮ่องกง', Flag: HK },
  { code: 'MO', name: 'มาเก๊า', Flag: MO },
  { code: 'SG', name: 'สิงคโปร์', Flag: SG },
  { code: 'MY', name: 'มาเลเซีย', Flag: MY },
  { code: 'JP', name: 'ญี่ปุ่น', Flag: JP },
  { code: 'KR', name: 'เกาหลีใต้', Flag: KR },
  { code: 'VN', name: 'เวียดนาม', Flag: VN },
  { code: 'ID', name: 'อินโดนีเซีย', Flag: ID },
  { code: 'PH', name: 'ฟิลิปปินส์', Flag: PH },
  { code: 'KH', name: 'กัมพูชา', Flag: KH },
  { code: 'IN', name: 'อินเดีย', Flag: IN },
  { code: 'AE', name: 'สหรัฐอาหรับเอมิเรตส์', Flag: AE },
  { code: 'SA', name: 'ซาอุดีอาระเบีย', Flag: SA },
  { code: 'AU', name: 'ออสเตรเลีย', Flag: AU },
  { code: 'NZ', name: 'นิวซีแลนด์', Flag: NZ },
  { code: 'GB', name: 'สหราชอาณาจักร', Flag: GB },
  { code: 'DE', name: 'เยอรมนี', Flag: DE },
  { code: 'CA', name: 'แคนาดา', Flag: CA },
  { code: 'MX', name: 'เม็กซิโก', Flag: MX },
  { code: 'TH', name: 'ไทย', Flag: TH },
]

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]))

export const countryName = (code: string | null | undefined) => (code ? tr(BY_CODE.get(code)?.name || code) : '')

/** Options for FormSelect (searchable — the list is longer than 7) — flag shows in the list AND in the closed box. */
export const COUNTRY_OPTIONS: FormSelectOption[] = COUNTRIES.map((c) => ({
  value: c.code,
  label: c.name,
  icon: <c.Flag aria-hidden className="h-4 w-auto shrink-0 rounded-sm shadow-sm" />,
  keywords: c.code,
}))

/** Flag icon, 3:2, rounded. Unknown code → nothing. Size via className (default h-4). */
export function CountryFlag({ code, className }: { code: string | null | undefined; className?: string }) {
  const c = code ? BY_CODE.get(code) : null
  if (!c) return null
  return <c.Flag aria-label={tr(c.name)} role="img" className={cn('h-4 w-auto shrink-0 rounded-sm shadow-sm', className)} />
}

/** Flag + country name (+ optional city) on one line. */
export function CountryLabel({ code, city, className }: { code: string | null | undefined; city?: string | null; className?: string }) {
  if (!code && !city) return <span className={className}>—</span>
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <CountryFlag code={code} />
      <span>{[city, countryName(code)].filter(Boolean).join(', ')}</span>
    </span>
  )
}
