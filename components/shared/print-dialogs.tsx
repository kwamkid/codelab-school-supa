'use client'

import { Loading } from '@/components/ui/loading'
import type { useDocumentPrint } from '@/hooks/useDocumentPrint'

/** Cover while the paper is being prepared. */
export default function PrintDialogs({ print }: { print: ReturnType<typeof useDocumentPrint> }) {
  return print.printing ? <Loading fullScreen text="กำลังเตรียมพิมพ์..." /> : null
}
