// Open an address in the phone's own browser (LINE's browser blocks Google sign-in and downloads).

import type { Liff } from '@line/liff'

/** For links that are sent on: tapped in a LINE chat they open Safari / Chrome, not LINE's browser. Ignored elsewhere. */
export function outsideLink(url: string) {
  const u = new URL(url)
  u.searchParams.set('openExternalBrowser', '1')
  return u.toString()
}

export function openOutside(liff: Liff | null | undefined, url: string) {
  if (url.startsWith('tel:')) window.location.href = url
  else if (liff?.isInClient?.()) liff.openWindow({ url, external: true })
  else if (/\bLine\//i.test(navigator.userAgent)) window.location.href = outsideLink(url) // LINE's browser without LIFF
  else window.open(url, '_blank', 'noopener')
}
