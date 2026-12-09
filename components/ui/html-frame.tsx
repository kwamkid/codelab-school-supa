'use client'

// Read-only view of admin-written HTML (lib/html-doc.ts look) in a sandboxed iframe: no scripts run,
// styles can't leak into the app. Height follows the content.

import { useEffect, useRef, useState } from 'react'
import { htmlDocument } from '@/lib/html-doc'
import { cn } from '@/lib/utils'

export function HtmlFrame({ html, title = 'เนื้อหา', className }: { html: string; title?: string; className?: string }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(240)
  const fit = () => {
    const doc = ref.current?.contentDocument
    if (doc?.body) setHeight(Math.max(120, doc.documentElement.scrollHeight))
  }
  // live preview: srcDoc changes → refit after the new document loads
  useEffect(() => { const t = setTimeout(fit, 400); return () => clearTimeout(t) }, [html])

  return (
    <iframe
      ref={ref}
      title={title}
      // allow-same-origin (no allow-scripts) = we can read the height, the page can't run code
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={htmlDocument(html)}
      onLoad={() => { fit(); setTimeout(fit, 400) }}
      style={{ height }}
      className={cn('w-full rounded-lg border-0 bg-white', className)}
    />
  )
}
