'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NumberInput } from '@/components/ui/number-input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrency, formatDate } from '@/lib/utils';
import { createCreditNote } from '@/lib/services/credit-notes';
import { useAuth } from '@/hooks/useAuth';

import { toast } from 'sonner';
interface IssueCreditNoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  enrollmentId: string;
  branchId: string;
  invoices: any[]; // list of tax invoices for this enrollment (CN ผูกกับ tax_invoices เท่านั้น)
  onSuccess: (creditNoteId: string) => void;
}

export default function IssueCreditNoteDialog({
  open,
  onOpenChange,
  enrollmentId,
  branchId,
  invoices,
  onSuccess,
}: IssueCreditNoteDialogProps) {
  const { adminUser } = useAuth();
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [refundType, setRefundType] = useState<'full' | 'partial'>('full');
  const [refundAmount, setRefundAmount] = useState('');
  const [reason, setReason] = useState('ยกเลิกการลงทะเบียนเรียน');
  const [submitting, setSubmitting] = useState(false);

  const selectedInvoice = invoices.find(inv => inv.id === selectedInvoiceId);
  const maxRefundAmount = selectedInvoice?.paid_amount || selectedInvoice?.total_amount || 0;
  const actualRefundAmount = refundType === 'full'
    ? maxRefundAmount
    : Math.min(Number(refundAmount) || 0, maxRefundAmount);

  const handleSubmit = async () => {
    if (!selectedInvoice || actualRefundAmount <= 0 || !reason.trim()) return;

    setSubmitting(true);
    try {
      const invoiceCompanyId = selectedInvoice.invoice_company_id;

      const vatAmount = Math.round((actualRefundAmount - actualRefundAmount / 1.07) * 100) / 100;
      const docNumber = selectedInvoice.tax_invoice_number || selectedInvoice.invoice_number;

      const creditNoteId = await createCreditNote({
        invoiceCompanyId,
        taxInvoiceId: selectedInvoice.id,
        enrollmentId,
        branchId,
        customerName: selectedInvoice.customer_name,
        customerPhone: selectedInvoice.customer_phone,
        customerEmail: selectedInvoice.customer_email,
        customerAddress: selectedInvoice.customer_address,
        customerTaxId: selectedInvoice.customer_tax_id,
        billingType: selectedInvoice.billing_type,
        billingName: selectedInvoice.billing_name,
        billingAddress: selectedInvoice.billing_address,
        billingTaxId: selectedInvoice.billing_tax_id,
        billingCompanyBranch: selectedInvoice.billing_company_branch,
        items: [{
          description: `คืนเงิน${refundType === 'partial' ? 'บางส่วน' : ''} - ${docNumber}`,
          amount: actualRefundAmount,
        }],
        refundAmount: actualRefundAmount,
        vatAmount,
        reason: reason.trim(),
        refundType,
        createdBy: adminUser?.id,
      });

      onSuccess(creditNoteId);
      onOpenChange(false);

      // Reset form
      setSelectedInvoiceId('');
      setRefundType('full');
      setRefundAmount('');
      setReason('ยกเลิกการลงทะเบียนเรียน');
    } catch (error) {
      console.error('Error creating credit note:', error);
      toast.error('เกิดข้อผิดพลาดในการออกใบลดหนี้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>ออกใบลดหนี้ / Issue Credit Note</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Select Invoice */}
          <div className="space-y-2">
            <Label>เลือกใบกำกับภาษีอ้างอิง</Label>
            <Select value={selectedInvoiceId} onValueChange={setSelectedInvoiceId}>
              <SelectTrigger>
                <SelectValue placeholder="เลือกใบกำกับภาษี..." />
              </SelectTrigger>
              <SelectContent>
                {invoices.map((inv: any) => (
                  <SelectItem key={inv.id} value={inv.id}>
                    {inv.tax_invoice_number || inv.invoice_number} — {formatCurrency(inv.total_amount)} ({formatDate(inv.issued_at || inv.created_at, 'short')})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedInvoice && (
            <>
              {/* Refund Type */}
              <div className="space-y-2">
                <Label>ประเภทการคืนเงิน</Label>
                <Select value={refundType} onValueChange={(v) => setRefundType(v as 'full' | 'partial')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full">
                      คืนเต็มจำนวน ({formatCurrency(maxRefundAmount)})
                    </SelectItem>
                    <SelectItem value="partial">คืนบางส่วน</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Refund Amount (partial only) */}
              {refundType === 'partial' && (
                <div className="space-y-2">
                  <Label>จำนวนเงินคืน (สูงสุด {formatCurrency(maxRefundAmount)})</Label>
                  <NumberInput
                    min={0}
                    max={maxRefundAmount}
                    value={refundAmount === '' ? null : Number(refundAmount)}
                    onValueChange={(n) => setRefundAmount(n == null ? '' : String(n))}
                    placeholder="0"
                    decimals={2}
                  />
                </div>
              )}

              {/* Reason */}
              <div className="space-y-2">
                <Label>เหตุผล</Label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="ระบุเหตุผลการคืนเงิน"
                />
              </div>

              {/* Summary */}
              <div className="bg-gray-50 rounded-lg p-4 space-y-1 text-base">
                <div className="flex justify-between">
                  <span className="text-gray-500">ใบกำกับภาษีอ้างอิง:</span>
                  <span className="font-medium">{selectedInvoice.tax_invoice_number || selectedInvoice.invoice_number}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">ยอดคืน:</span>
                  <span className="font-semibold text-red-600">{formatCurrency(actualRefundAmount)}</span>
                </div>
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ยกเลิก
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!selectedInvoice || actualRefundAmount <= 0 || !reason.trim() || submitting}
            loading={submitting}
            className="bg-red-600 hover:bg-red-700"
          >
            ออกใบลดหนี้
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
