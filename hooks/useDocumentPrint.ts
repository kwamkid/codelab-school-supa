'use client'

// Print issued papers from any page: const print = useDocumentPrint() + <PrintDialogs print={print} />

import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { printBill, printDocuments } from '@/components/invoices/document-data'
import type { BillDetail, DocumentKind } from '@/lib/billing/types'

export function useDocumentPrint() {
  const [printing, setPrinting] = useState(false)

  const run = useCallback(async (job: () => Promise<void>) => {
    setPrinting(true)
    try { await job() } catch (e) {
      toast.error(e instanceof Error ? e.message : 'พิมพ์เอกสารไม่สำเร็จ')
    } finally { setPrinting(false) }
  }, [])

  const printPapers = useCallback((kind: DocumentKind, ids: string[]) => run(() => printDocuments(kind, ids)), [run])

  return {
    printing,
    printPapers,
    printBill: useCallback((detail: BillDetail) => run(() => printBill(detail)), [run]),
    printReceipt: useCallback((id: string) => printPapers('receipt', [id]), [printPapers]),
    printCreditNote: useCallback((id: string) => printPapers('credit-note', [id]), [printPapers]),
    printRefundNote: useCallback((id: string) => printPapers('refund-note', [id]), [printPapers]),
  }
}
