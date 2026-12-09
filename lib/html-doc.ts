// One look for admin-written HTML pages (trip info …): the same document wraps the read-only
// frame (HtmlFrame), the WYSIWYG editor and the live preview, so what the admin edits is what
// parents see. Rendered only inside sandboxed iframes — styles can't leak into the app, no scripts run.

export const HTML_DOC_CSS = `
  body{margin:0;padding:16px;font-family:'Sarabun','Noto Sans Thai',system-ui,sans-serif;font-size:16px;line-height:1.6;color:#1f2937}
  img{max-width:100%;height:auto;border-radius:8px}
  table{border-collapse:collapse;width:100%}td,th{border:1px solid #e5e7eb;padding:6px 8px;text-align:left}
  h1,h2,h3{line-height:1.3;margin:.6em 0 .3em}a{color:#2563eb}
`

export function htmlDocument(body: string, extraCss = '') {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>${HTML_DOC_CSS}${extraCss}</style></head><body>${body}</body></html>`
}
