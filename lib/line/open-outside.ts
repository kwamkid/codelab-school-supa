// Open an address in the phone's own browser (LINE's browser blocks Google sign-in and downloads).

import type { Liff } from '@line/liff'

export function openOutside(liff: Liff | null | undefined, url: string) {
  if (url.startsWith('tel:')) window.location.href = url
  else if (liff?.isInClient?.()) liff.openWindow({ url, external: true })
  else window.open(url, '_blank', 'noopener')
}
