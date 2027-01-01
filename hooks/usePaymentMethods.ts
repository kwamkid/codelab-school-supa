'use client'

// How this branch takes money (settings → การชำระเงิน) + the one picked. Used by every form that receives money.

import { useEffect, useState } from 'react'
import { getBranchPaymentSettings, getDefaultBranchPaymentSettings } from '@/lib/services/branch-payment-settings'
import type { BranchPaymentSettings, PaymentMethod } from '@/types/models'

/** `cheque`: schools and companies may pay by cheque */
export function usePaymentMethods(branchId: string, cheque: boolean) {
  const [settings, setSettings] = useState<BranchPaymentSettings>(() => getDefaultBranchPaymentSettings(branchId))
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer')

  useEffect(() => {
    if (!branchId) return
    let live = true
    getBranchPaymentSettings(branchId).then((s) => {
      if (!live) return
      const enabledMethods: PaymentMethod[] = cheque ? [...s.enabledMethods, 'cheque'] : s.enabledMethods
      setSettings({ ...s, enabledMethods })
      setMethod((m) => (enabledMethods.includes(m) ? m : enabledMethods[0] ?? 'cash'))
    }).catch(() => {})
    return () => { live = false }
  }, [branchId, cheque])

  return { settings, method, setMethod }
}
