'use client'

import { notFound, useParams } from 'next/navigation'
import { NewPaperPage } from '@/components/billing/new-paper'
import { FORM_KINDS } from '@/lib/billing/labels'
import type { FormKind } from '@/lib/billing/types'

/** Tax invoice, receipt or deposit paper straight from its own list. */
export default function Page() {
  const { kind } = useParams<{ kind: string }>()
  if (!Object.hasOwn(FORM_KINDS, kind) || !FORM_KINDS[kind as FormKind].pays) notFound()
  return <NewPaperPage kind={kind as FormKind} />
}
