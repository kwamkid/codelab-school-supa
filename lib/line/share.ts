// Share something from the parent app to a LINE friend / group.
// shareTargetPicker (needs the LIFF app's switch in LINE Developers) → LINE's share page → copy.

import { toast } from 'sonner'
import { copyText } from '@/components/ui/copy-button'
import { said, tr } from '@/lib/i18n/parent'

/** `images` (public https URLs) are sent as real pictures by the picker; the other ways send their links. */
export async function shareToLine(liff: any, { text, images = [], sent }: { text: string; images?: string[]; sent: string }) {
  const plain = [text, ...images].join('\n')
  try {
    if (liff?.isApiAvailable?.('shareTargetPicker')) {
      const res = await liff.shareTargetPicker([
        ...images.slice(0, 4).map((url) => ({ type: 'image', originalContentUrl: url, previewImageUrl: url })),
        { type: 'text', text },
      ])
      if (res) toast.success(sent) // closed without picking anyone = no result
      return
    }
    const url = `https://line.me/R/share?text=${encodeURIComponent(plain)}`
    if (liff?.openWindow) liff.openWindow({ url, external: true })
    else window.open(url, '_blank')
  } catch (error: any) {
    if (String(error?.message || '').includes('CANCEL')) return
    if (await copyText(plain)) toast.success(tr('คัดลอกข้อความแล้ว วางส่งใน LINE ได้เลย'))
    else toast.error(said(error?.message) || tr('แชร์ไม่สำเร็จ'))
  }
}
