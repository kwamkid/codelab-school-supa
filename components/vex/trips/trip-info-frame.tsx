'use client'

// Renders a trip's info page (HTML built from the organizer's PDF/slides) in a sandboxed iframe:
// no scripts run, styles can't leak into the app. Height follows the content.
// Used by the admin preview and the parent LIFF form.

import { useRef, useState } from 'react'

const BASE_CSS = `
  body{margin:0;padding:16px;font-family:'Sarabun','Noto Sans Thai',system-ui,sans-serif;font-size:16px;line-height:1.6;color:#1f2937}
  img{max-width:100%;height:auto;border-radius:8px}
  table{border-collapse:collapse;width:100%}td,th{border:1px solid #e5e7eb;padding:6px 8px;text-align:left}
  h1,h2,h3{line-height:1.3;margin:.6em 0 .3em}a{color:#2563eb}
`

export function TripInfoFrame({ html }: { html: string | null | undefined }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(240)
  if (!html?.trim()) return <p className="text-gray-500">ยังไม่มีข้อมูลงาน</p>

  const fit = () => {
    const doc = ref.current?.contentDocument
    if (doc?.body) setHeight(Math.max(120, doc.documentElement.scrollHeight))
  }

  return (
    <iframe
      ref={ref}
      title="ข้อมูลงาน"
      // allow-same-origin (no allow-scripts) = we can read the height, the page can't run code
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>${BASE_CSS}</style></head><body>${html}</body></html>`}
      onLoad={() => { fit(); setTimeout(fit, 400) }}
      style={{ height }}
      className="w-full rounded-lg bg-white border-0"
    />
  )
}
