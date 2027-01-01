'use client'

// Read-only view of admin-written HTML (lib/html-doc.ts look) in a sandboxed iframe: no scripts run,
// styles can't leak into the app. Height follows the content.

import { useEffect, useRef, useState } from 'react'
import { htmlDocument } from '@/lib/html-doc'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n/core'

export function HtmlFrame({ html, title = tr('เนื้อหา'), className }: { html: string; title?: string; className?: string }) {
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

/** A whole document made by our own tools (brand book), filling the admin page edge to edge and scrolling inside.
 *  It may run its own script (phone menu, copy colour) but in an opaque origin: no access to the app, session or storage. */
export function DocFrame({ html, title }: { html: string; title: string }) {
  return (
    <div className="-m-4 md:-m-6 -mb-12 md:-mb-12 chat-shell overflow-hidden bg-white">
      <iframe
        title={title}
        sandbox="allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox"
        allow="clipboard-write"
        srcDoc={html}
        className="block h-full w-full border-0"
      />
    </div>
  )
}
