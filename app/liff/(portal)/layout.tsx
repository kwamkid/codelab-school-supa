'use client'

// Shared shell for the parent portal tabs. Mounts LiffProvider ONCE so LIFF
// initialises a single time and survives tab switches. Renders the fixed bottom
// tab bar. Each page renders its own header/title.
// externalBrowserLogin={false}: LIFF's auto-login outside LINE (desktop Chrome,
// LINE's plain webview) returns to the endpoint root /liff and loses the page —
// a trip/feedback link landed on the home page. requireLogin then calls
// liff.login({ redirectUri: current URL }), which comes back to the same page.

import { LiffProvider } from '@/components/liff/liff-provider'
import { BottomNav } from '@/components/liff/bottom-nav'

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <LiffProvider requireLogin={true} externalBrowserLogin={false}>
      <div className="liff-nav-space min-h-screen bg-gray-50 pb-[72px]"><div className="liff-frame">{children}</div></div>
      <BottomNav />
    </LiffProvider>
  )
}
