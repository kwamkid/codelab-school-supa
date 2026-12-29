// app/api/admin/marketing/brand-book/route.ts
// GET → the brand book page (HTML from private bucket `brand-docs`) with every `brand-doc:<path>` swapped for a
// signed URL. Any active staff (owner 30 Dec 2026). Uploaded by scripts/marketing/upload-brand-book.mjs.

import { NextRequest, NextResponse } from 'next/server'
import { requireStaff, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const BUCKET = 'brand-docs'
const PAGE = 'codelab/index.html'
const SIGNED_URL_TTL_S = 12 * 3600 // a tab left open all day still plays and downloads
const REF = /brand-doc:([\w./-]+)/g

export async function GET(request: NextRequest) {
  const auth = await requireStaff(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  try {
    const storage = createServiceClient().storage.from(BUCKET)
    const page = await storage.download(PAGE)
    if (page.error) throw page.error
    const html = await page.data.text()

    const paths = Array.from(new Set(Array.from(html.matchAll(REF), (m) => m[1])))
    const signed = await storage.createSignedUrls(paths, SIGNED_URL_TTL_S)
    if (signed.error) throw signed.error
    const urls = new Map((signed.data ?? []).map((r) => [r.path, r.signedUrl]))

    const withUrls = html
      // download links: &download=<name> makes storage send it as a file, not open it
      .replace(/href="brand-doc:([\w./-]+)"/g, (_, p) => `href="${urls.get(p) ?? ''}&download=codelab-man-${p.split('/').pop()}"`)
      .replace(REF, (_, p) => urls.get(p) ?? '')
    return NextResponse.json({ html: withUrls }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    console.error('[marketing/brand-book] error:', e)
    return NextResponse.json({ error: 'โหลดแบรนด์บุ๊กไม่สำเร็จ' }, { status: 500 })
  }
}
