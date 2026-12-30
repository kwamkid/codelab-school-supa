'use client';

import { allergyText } from '@/lib/allergy';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Enrollment, Class, Student, Parent, Branch, Subject, Teacher } from '@/types/models';
import { getEnrollment, cancelEnrollment, updateEnrollment, deleteEnrollment } from '@/lib/services/enrollments';
import { getClass } from '@/lib/services/classes';
import { getParent, getStudent } from '@/lib/services/parents';
import { getBranch } from '@/lib/services/branches';
import { getSubject } from '@/lib/services/subjects';
import { getTeacher } from '@/lib/services/teachers';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { DetailPanel, DetailSection, DetailRows, DetailRow } from '@/components/ui/detail-panel';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { SubjectBadge } from '@/components/ui/subject-badge';
import { Pill, type PillTone } from '@/components/ui/pill';
import {
  Edit,
  Printer,
  DollarSign,
  Calendar,
  Clock,
  User,
  GraduationCap,
  CalendarClock,
  RotateCcw,
  School,
  Phone,
  Mail,
  AlertCircle,
  History,
  XCircle,
  Trash2,
  MoreVertical,
  CreditCard,
  CheckCircle,
  Loader2
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { SectionLoading } from '@/components/ui/loading';
import { formatDate, formatCurrency, getDayName } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getMakeupClassesByStudent } from '@/lib/services/makeup';
import { getPaymentSummary, createPaymentTransaction, deletePaymentTransaction } from '@/lib/services/payment-transactions';
import { getBranchPaymentSettings } from '@/lib/services/branch-payment-settings';
import { PaymentTransaction, PaymentMethod, BranchPaymentSettings } from '@/types/models';
import PaymentSummaryCard from '@/components/enrollments/payment/payment-summary-card';
import PaymentTransactionList from '@/components/enrollments/payment/payment-transaction-list';
import AddPaymentDialog from '@/components/enrollments/payment/add-payment-dialog';
import { useBranch } from '@/contexts/BranchContext';
import { useAuth } from '@/hooks/useAuth';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { ActionButton } from '@/components/ui/action-button';
import { Receipt } from '@/types/models';
import { createReceipt } from '@/lib/services/receipts';
import { createTaxInvoiceReceipt } from '@/lib/services/tax-invoices';
import { adminMutation } from '@/lib/admin-mutation';
import IssueCreditNoteDialog from '@/components/invoices/issue-credit-note-dialog';
import IssueRefundNoteDialog from '@/components/invoices/issue-refund-note-dialog';
import RequestTaxInvoiceDialog from '@/components/invoices/request-tax-invoice-dialog';
import { useDocumentPrint } from '@/hooks/useDocumentPrint';
import PrintDialogs from '@/components/shared/print-dialogs';
import { FileText } from 'lucide-react';
import { getInvoiceCompany } from '@/lib/services/invoice-companies';
import { InvoiceCompany } from '@/types/models';
import { Tooltip } from '@/components/ui/tooltip';
import { authFetch } from '@/lib/auth-fetch';
import { BranchBadge } from '@/components/ui/branch-badge';
import { usePageRefresh } from '@/hooks/usePageRefresh';

const statusTones: Record<string, PillTone> = {
  'active': 'green',
  'completed': 'gray',
  'dropped': 'red',
  'transferred': 'blue',
  'paused': 'amber',
};

const statusLabels = {
  'active': 'กำลังเรียน',
  'completed': 'จบแล้ว',
  'dropped': 'ยกเลิก',
  'transferred': 'ย้ายคลาส',
  'paused': 'พักเรียน',
};

const paymentStatusTones: Record<string, PillTone> = {
  'pending': 'amber',
  'partial': 'orange',
  'paid': 'green',
};

const paymentStatusLabels = {
  'pending': 'รอชำระ',
  'partial': 'ชำระบางส่วน',
  'paid': 'ชำระแล้ว',
};

const paymentMethodLabels: Record<string, string> = {
  'cash': 'เงินสด',
  'bank_transfer': 'โอนเงิน',
  'promptpay': 'PromptPay',
  'credit_card': 'บัตรเครดิต',
  'online': 'ชำระออนไลน์',
  // Legacy
  'transfer': 'โอนเงิน',
  'credit': 'บัตรเครดิต',
};

export default function EnrollmentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const enrollmentId = params.id as string;
  const { canViewBranch } = useBranch();
  const { adminUser } = useAuth();
  
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [classData, setClassData] = useState<Class | null>(null);
  const [student, setStudent] = useState<Student | null>(null);
  const [parent, setParent] = useState<Parent | null>(null);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelRefundType, setCancelRefundType] = useState<'none' | 'full' | 'partial'>('full');
  const [cancelRefundAmount, setCancelRefundAmount] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [makeupClasses, setMakeupClasses] = useState<any[]>([]);

  // Payment transaction states
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>([]);
  const [paymentTotalPaid, setPaymentTotalPaid] = useState(0);
  const [paymentRemaining, setPaymentRemaining] = useState(0);
  const [paymentSettings, setPaymentSettings] = useState<BranchPaymentSettings>({ id: '', branchId: '', enabledMethods: ['cash', 'bank_transfer'], bankAccounts: [], onlinePaymentEnabled: false });
  const [showAddPaymentDialog, setShowAddPaymentDialog] = useState(false);

  // Invoice states
  const [invoices, setInvoices] = useState<any[]>([]);

  // Credit note states
  const [creditNotes, setCreditNotes] = useState<any[]>([]);
  const [showIssueCNDialog, setShowIssueCNDialog] = useState(false);
  const [showIssueRNDialog, setShowIssueRNDialog] = useState(false);

  // Shared print hook
  const print = useDocumentPrint();

  // Tax invoice request states
  const [invoiceCompany, setInvoiceCompany] = useState<InvoiceCompany | null>(null);
  const [showRequestTaxInvoiceDialog, setShowRequestTaxInvoiceDialog] = useState(false);
  const [selectedInvoiceForTax, setSelectedInvoiceForTax] = useState<any>(null);

  // Compute total refundable: max of payment_transactions total and invoices paid total
  const invoiceTotalPaid = invoices.reduce((sum: number, inv: any) => sum + (inv.paid_amount || 0), 0);
  const refundableAmount = Math.max(paymentTotalPaid, invoiceTotalPaid);

  useEffect(() => {
    if (adminUser) {
      loadEnrollmentDetails();
    }
  }, [enrollmentId, adminUser]);

  const loadEnrollmentDetails = async () => {
    if (!enrollmentId) {
      setLoading(false);
      return;
    }

    console.log('Loading enrollment details for:', enrollmentId);
    
    try {
      const enrollmentData = await getEnrollment(enrollmentId);
      console.log('Enrollment data:', enrollmentData);
      
      if (!enrollmentData) {
        toast.error('ไม่พบข้อมูลการลงทะเบียน');
        router.push('/enrollments');
        return;
      }
      
      // Check if user can view this enrollment's branch
      if (!canViewBranch(enrollmentData.branchId)) {
        toast.error('คุณไม่มีสิทธิ์ดูข้อมูลการลงทะเบียนนี้');
        router.push('/enrollments');
        return;
      }
      
      setEnrollment(enrollmentData);
      
      // Load all related data
      const [classInfo, parentInfo, studentInfo] = await Promise.all([
        getClass(enrollmentData.classId),
        getParent(enrollmentData.parentId),
        getStudent(enrollmentData.parentId, enrollmentData.studentId)
      ]);
      
      console.log('Related data:', { classInfo, parentInfo, studentInfo });
      
      if (!classInfo || !parentInfo || !studentInfo) {
        toast.error('ไม่สามารถโหลดข้อมูลที่เกี่ยวข้องได้');
        setLoading(false);
        return;
      }
      
      setClassData(classInfo);
      setParent(parentInfo);
      setStudent(studentInfo);
      
      // Load additional data
      const [branchInfo, subjectInfo, teacherInfo, makeupData] = await Promise.all([
        getBranch(classInfo.branchId),
        getSubject(classInfo.subjectId),
        getTeacher(classInfo.teacherId),
        getMakeupClassesByStudent(enrollmentData.studentId)
      ]);
      
      setBranch(branchInfo);
      setSubject(subjectInfo);
      setTeacher(teacherInfo);
      setMakeupClasses(makeupData.filter(m => m.originalClassId === enrollmentData.classId));

      // Load payment data + invoices
      try {
        const [paymentSummary, settings] = await Promise.all([
          getPaymentSummary(enrollmentId),
          getBranchPaymentSettings(classInfo.branchId),
        ]);
        setPaymentTransactions(paymentSummary.transactions);
        setPaymentTotalPaid(paymentSummary.totalPaid);
        setPaymentRemaining(paymentSummary.remaining);
        setPaymentSettings(settings);
      } catch (error) {
        console.error('Error loading payment data:', error);
      }

      // Load invoices + credit notes + invoice company
      try {
        const [invoiceRes, cnRes] = await Promise.all([
          authFetch(`/api/admin/invoices?enrollmentId=${enrollmentId}&_t=${Date.now()}`),
          authFetch(`/api/admin/credit-notes?enrollmentId=${enrollmentId}&_t=${Date.now()}`),
        ]);
        if (invoiceRes.ok) {
          setInvoices(await invoiceRes.json() || []);
        }
        if (cnRes.ok) {
          setCreditNotes(await cnRes.json() || []);
        }
      } catch (error) {
        console.error('Error loading invoices/credit notes:', error);
      }

      // Load invoice company (to check VAT registration)
      if (branchInfo?.invoiceCompanyId) {
        try {
          const company = await getInvoiceCompany(branchInfo.invoiceCompanyId);
          setInvoiceCompany(company);
        } catch (error) {
          console.error('Error loading invoice company:', error);
        }
      }

      setLoading(false);
    } catch (error) {
      console.error('Error loading enrollment details:', error);
      toast.error('ไม่สามารถโหลดข้อมูลได้');
      setLoading(false);
    }
  };

  usePageRefresh(loadEnrollmentDetails);

  const handleCancelEnrollment = async () => {
    if (!cancelReason.trim()) {
      toast.error('กรุณาระบุเหตุผลในการยกเลิก');
      return;
    }

    setCancelling(true);
    try {
      await cancelEnrollment(enrollmentId, cancelReason);
      toast.success('ยกเลิกการลงทะเบียนเรียบร้อยแล้ว');

      // Create refund payment transaction if refund is selected
      if (cancelRefundType !== 'none' && refundableAmount > 0) {
        const refundAmt = cancelRefundType === 'full'
          ? refundableAmount
          : Math.min(Number(cancelRefundAmount) || 0, refundableAmount);

        if (refundAmt > 0) {
          try {
            // Create negative payment transaction as refund
            await createPaymentTransaction({
              enrollmentId,
              amount: -refundAmt,
              method: 'cash',
              transactionDate: new Date(),
              note: `คืนเงิน${cancelRefundType === 'partial' ? 'บางส่วน' : 'เต็มจำนวน'} - ยกเลิกการลงทะเบียน: ${cancelReason}`,
              recordedBy: adminUser?.id,
            });
            toast.success(`คืนเงิน ${formatCurrency(refundAmt)} เรียบร้อย`);
          } catch (refundError) {
            console.error('Error creating refund transaction:', refundError);
            toast.error('ยกเลิกสำเร็จ แต่ไม่สามารถบันทึกการคืนเงินได้');
          }

          // Create refund document
          const isVat = invoiceCompany?.isVatRegistered || false;
          if (isVat) {
            // VAT: create credit note linked to tax invoice
            const taxInvs = invoices.filter((d: any) => d.documentType === 'tax-invoice' || d.documentType === 'tax-invoice-receipt');
            if (taxInvs.length > 0) {
              try {
                const { createCreditNote } = await import('@/lib/services/credit-notes');
                const inv = taxInvs[0];
                const vatAmount = Math.round((refundAmt - refundAmt / 1.07) * 100) / 100;
                const docNumber = inv.tax_invoice_number || inv.invoice_number;
                const cnId = await createCreditNote({
                  invoiceCompanyId: inv.invoice_company_id,
                  taxInvoiceId: inv.id,
                  enrollmentId,
                  branchId: enrollment!.branchId,
                  customerName: inv.customer_name,
                  customerPhone: inv.customer_phone,
                  customerEmail: inv.customer_email,
                  billingType: inv.billing_type,
                  billingName: inv.billing_name,
                  billingAddress: inv.billing_address,
                  billingTaxId: inv.billing_tax_id,
                  billingCompanyBranch: inv.billing_company_branch,
                  items: [{
                    description: `คืนเงิน${cancelRefundType === 'partial' ? 'บางส่วน' : ''} - ${docNumber}`,
                    amount: refundAmt,
                  }],
                  refundAmount: refundAmt,
                  vatAmount,
                  reason: cancelReason,
                  refundType: cancelRefundType === 'full' ? 'full' : 'partial',
                  createdBy: adminUser?.id,
                });
                print.printCreditNote(cnId);
                toast.success('สร้างใบลดหนี้เรียบร้อย');
              } catch (cnError) {
                console.error('Error creating credit note:', cnError);
              }
            }
          } else {
            // Non-VAT: create refund note linked to receipt
            const receipts = invoices.filter((d: any) => d.documentType === 'receipt');
            if (receipts.length > 0) {
              try {
                const { createRefundNote } = await import('@/lib/services/credit-notes');
                const inv = receipts[0];
                const docNumber = inv.receipt_number || inv.invoice_number;
                const rnId = await createRefundNote({
                  invoiceCompanyId: inv.invoice_company_id,
                  receiptId: inv.id,
                  enrollmentId,
                  branchId: enrollment!.branchId,
                  customerName: inv.customer_name,
                  customerPhone: inv.customer_phone,
                  customerEmail: inv.customer_email,
                  customerAddress: inv.customer_address,
                  items: [{
                    description: `คืนเงิน${cancelRefundType === 'partial' ? 'บางส่วน' : ''} - ${docNumber}`,
                    amount: refundAmt,
                  }],
                  refundAmount: refundAmt,
                  reason: cancelReason,
                  refundType: cancelRefundType === 'full' ? 'full' : 'partial',
                  createdBy: adminUser?.id,
                });
                print.printRefundNote(rnId);
                toast.success('สร้างใบบันทึกคืนเงินเรียบร้อย');
              } catch (rnError) {
                console.error('Error creating refund note:', rnError);
              }
            }
          }
        }
      }

      loadEnrollmentDetails();
    } catch (error) {
      console.error('Error cancelling enrollment:', error);
      toast.error('ไม่สามารถยกเลิกการลงทะเบียนได้');
    } finally {
      setCancelling(false);
      setCancelReason('');
      setCancelRefundType('full');
      setCancelRefundAmount('');
    }
  };

  const handleDeleteEnrollment = async () => {
    setDeleting(true);
    try {
      await deleteEnrollment(enrollmentId);
      toast.success('ลบการลงทะเบียนเรียบร้อยแล้ว');
      router.push('/enrollments');
    } catch (error) {
      console.error('Error deleting enrollment:', error);
      toast.error('ไม่สามารถลบการลงทะเบียนได้');
    } finally {
      setDeleting(false);
    }
  };

  const handleAddPayment = async (data: {
    amount: number;
    method: PaymentMethod;
    note?: string;
  }) => {
    try {
      // 1. Record payment transaction
      await createPaymentTransaction({
        enrollmentId,
        amount: data.amount,
        method: data.method,
        transactionDate: new Date(),
        note: data.note,
        recordedBy: adminUser?.id,
      });

      // 2. Auto-create document for this payment
      if (branch?.invoiceCompanyId && enrollment) {
        try {
          const firstDoc = invoices[0];
          const studentName = student?.nickname || student?.name || '';
          const className = classData?.name || '';
          const refLabel = firstDoc
            ? ` (อ้างอิง ${firstDoc.invoice_number})`
            : '';
          const parentDisplayName = parent?.displayName || '';

          const isVat = invoiceCompany?.isVatRegistered || false;
          const vatAmount = isVat ? Math.round((data.amount - data.amount / 1.07) * 100) / 100 : 0;
          const netSubtotal = isVat ? Math.round((data.amount / 1.07) * 100) / 100 : data.amount;

          if (isVat) {
            // VAT company: auto-issue ใบกำกับภาษี/ใบเสร็จรับเงิน
            await createTaxInvoiceReceipt({
              invoiceCompanyId: branch.invoiceCompanyId,
              enrollmentId,
              branchId: enrollment.branchId,
              customerName: parentDisplayName,
              customerPhone: parent?.phone || undefined,
              customerEmail: parent?.email || undefined,
              customerAddress: firstDoc?.customer_address || undefined,
              items: [{
                description: `ชำระค่าเรียน${refLabel}`,
                studentName,
                className,
                amount: data.amount,
              }],
              subtotal: netSubtotal,
              vatAmount,
              totalAmount: data.amount,
              paymentMethod: data.method,
              paymentType: 'deposit',
              paidAmount: data.amount,
              createdBy: adminUser?.id,
            });
          } else {
            // Non-VAT company: auto-issue ใบเสร็จรับเงิน
            await createReceipt({
              invoiceCompanyId: branch.invoiceCompanyId,
              enrollmentId,
              branchId: enrollment.branchId,
              customerName: parentDisplayName,
              customerPhone: parent?.phone || undefined,
              customerEmail: parent?.email || undefined,
              customerAddress: firstDoc?.customer_address || undefined,
              customerTaxId: firstDoc?.customer_tax_id || undefined,
              items: [{
                description: `ชำระค่าเรียน${refLabel}`,
                studentName,
                className,
                amount: data.amount,
              }],
              subtotal: netSubtotal,
              vatAmount,
              totalAmount: data.amount,
              paymentMethod: data.method,
              paymentType: 'deposit',
              paidAmount: data.amount,
              createdBy: adminUser?.id,
            });
          }
        } catch (invoiceError) {
          console.error('Error creating document:', invoiceError);
          toast.error('บันทึกการชำระสำเร็จ แต่ออกเอกสารไม่ได้');
        }
      }

      const docLabel = invoiceCompany?.isVatRegistered ? 'ใบกำกับภาษี/ใบเสร็จ' : 'ใบเสร็จ';
      toast.success(`บันทึกการชำระเงิน + ออก${docLabel}เรียบร้อย`);
      await loadEnrollmentDetails();
    } catch (error) {
      console.error('Error adding payment:', error);
      toast.error('ไม่สามารถบันทึกการชำระเงินได้');
      throw error;
    }
  };

  const handleDeleteTransaction = async (txId: string) => {
    try {
      await deletePaymentTransaction(txId, enrollmentId);
      toast.success('ลบรายการชำระเงินเรียบร้อย');
      loadEnrollmentDetails();
    } catch (error) {
      console.error('Error deleting transaction:', error);
      toast.error('ไม่สามารถลบรายการได้');
    }
  };

  const handlePrintReceipt = (invoiceId?: string) => {
    const id = invoiceId || invoices[0]?.id;
    if (!id) {
      toast.error('ไม่พบใบเสร็จ');
      return;
    }
    print.printReceipt(id);
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!enrollment || !classData || !student || !parent) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลการลงทะเบียน</p>
        <Link href="/enrollments" className="text-red-500 hover:text-red-600 mt-4 inline-block">
          กลับไปหน้ารายการลงทะเบียน
        </Link>
      </div>
    );
  }

  const isActive = enrollment.status === 'active';
  const isUpcoming = isActive && !!classData.startDate && new Date(classData.startDate) > new Date();
  const statusPill = isUpcoming
    ? { label: 'รอเริ่มเรียน', tone: 'amber' as PillTone }
    : { label: statusLabels[enrollment.status], tone: statusTones[enrollment.status] };
  const creditNoteList = creditNotes.filter((cn: any) => cn.document_type !== 'refund-note');
  const refundNoteList = creditNotes.filter((cn: any) => cn.document_type === 'refund-note');
  const canAddPayment = enrollment.payment.status !== 'paid' && enrollment.status !== 'dropped';

  return (
    <div className="enroll-page app-page max-w-7xl mx-auto">
      <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title={student.nickname && student.nickname !== student.name ? `${student.name} (${student.nickname})` : student.name}
        backHref="/enrollments"
        className="mb-0"
        description={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-gray-600">ลงทะเบียนเมื่อ {formatDate(enrollment.enrolledAt, 'long')}</span>
            <Pill tone={statusPill.tone}>{statusPill.label}</Pill>
            {branch && <BranchBadge branchId={branch.id} name={branch.name} size="sm" />}
          </div>
        }
        action={
          <>
            {canAddPayment && (
              <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
                <Button
                  className="bg-green-600 hover:bg-green-700 max-lg:hidden"
                  onClick={() => setShowAddPaymentDialog(true)}
                >
                  <CreditCard className="h-4 w-4" />
                  รับชำระเพิ่ม
                </Button>
              </PermissionGuard>
            )}

            {/* Print Document Dropdown */}
            {(invoices.length > 0 || creditNotes.length > 0) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    <Printer className="h-4 w-4" />
                    พิมพ์เอกสาร
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {/* Tax Invoice / Receipt (VAT) */}
                  {invoices.filter((d: any) => d.documentType === 'tax-invoice-receipt' || d.documentType === 'tax-invoice').length > 0 && (
                    <>
                      <DropdownMenuLabel className="text-sm text-gray-500">ใบกำกับภาษี</DropdownMenuLabel>
                      {invoices
                        .filter((d: any) => d.documentType === 'tax-invoice-receipt' || d.documentType === 'tax-invoice')
                        .map((inv: any) => (
                          <DropdownMenuItem key={inv.id} onClick={() => handlePrintReceipt(inv.id)}>
                            {inv.documentType === 'tax-invoice-receipt' ? 'ใบกำกับภาษี/ใบเสร็จ' : 'ใบกำกับภาษี'} {inv.invoice_number}
                          </DropdownMenuItem>
                        ))
                      }
                    </>
                  )}
                  {/* Receipt (non-VAT) */}
                  {invoices.filter((d: any) => d.documentType === 'receipt').length > 0 && (
                    <>
                      <DropdownMenuLabel className="text-sm text-gray-500">ใบเสร็จรับเงิน</DropdownMenuLabel>
                      {invoices
                        .filter((d: any) => d.documentType === 'receipt')
                        .map((inv: any) => (
                          <DropdownMenuItem key={inv.id} onClick={() => handlePrintReceipt(inv.id)}>
                            ใบเสร็จ {inv.invoice_number}
                          </DropdownMenuItem>
                        ))
                      }
                    </>
                  )}
                  {/* Credit Notes */}
                  {creditNoteList.length > 0 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-sm text-gray-500">ใบลดหนี้</DropdownMenuLabel>
                      {creditNoteList.map((cn: any) => (
                        <DropdownMenuItem key={cn.id} onClick={() => print.printCreditNote(cn.id)}>
                          ใบลดหนี้ {cn.credit_note_number}
                        </DropdownMenuItem>
                      ))}
                    </>
                  )}
                  {/* Refund Notes */}
                  {refundNoteList.length > 0 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-sm text-gray-500">ใบบันทึกคืนเงิน</DropdownMenuLabel>
                      {refundNoteList.map((cn: any) => (
                        <DropdownMenuItem key={cn.id} onClick={() => print.printCreditNote(cn.id)}>
                          ใบบันทึกคืนเงิน {cn.credit_note_number}
                        </DropdownMenuItem>
                      ))}
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* Actions Dropdown */}
            <DropdownMenu>
              <Tooltip label="จัดการ">
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="จัดการ">
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel>จัดการ</DropdownMenuLabel>
                <DropdownMenuSeparator />

                {isActive && (
                  <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
                    <Link href={`/enrollments/${enrollmentId}/edit`}>
                      <DropdownMenuItem>
                        <Edit className="h-4 w-4 mr-2" />
                        แก้ไขข้อมูล
                      </DropdownMenuItem>
                    </Link>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <DropdownMenuItem
                          className="text-orange-600"
                          onSelect={(e) => e.preventDefault()}
                        >
                          <XCircle className="h-4 w-4 mr-2" />
                          ยกเลิกการลงทะเบียน
                        </DropdownMenuItem>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>ยืนยันการยกเลิก</AlertDialogTitle>
                          <AlertDialogDescription>
                            คุณแน่ใจหรือไม่ที่จะยกเลิกการลงทะเบียนของ {student.nickname} ({student.name})?
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <div className="my-4 space-y-4">
                          <div>
                            <label className="font-medium">เหตุผลในการยกเลิก</label>
                            <Textarea
                              placeholder="กรุณาระบุเหตุผล..."
                              value={cancelReason}
                              onChange={(e) => setCancelReason(e.target.value)}
                              className="mt-2"
                            />
                          </div>

                          {/* Refund options - show if has payment */}
                          {refundableAmount > 0 && (
                            <div>
                              <label className="font-medium">การคืนเงิน</label>
                              <Select value={cancelRefundType} onValueChange={(v) => setCancelRefundType(v as any)}>
                                <SelectTrigger className="mt-2">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="full">
                                    คืนเต็มจำนวน ({formatCurrency(refundableAmount)})
                                  </SelectItem>
                                  <SelectItem value="partial">คืนบางส่วน</SelectItem>
                                  <SelectItem value="none">ไม่คืนเงิน</SelectItem>
                                </SelectContent>
                              </Select>

                              {cancelRefundType === 'partial' && (
                                <div className="mt-2">
                                  <label className="text-sm text-gray-500">
                                    จำนวนเงินคืน (สูงสุด {formatCurrency(refundableAmount)})
                                  </label>
                                  <Input
                                    type="number"
                                    min={0}
                                    max={refundableAmount}
                                    value={cancelRefundAmount}
                                    onChange={(e) => setCancelRefundAmount(e.target.value)}
                                    placeholder="0"
                                    className="mt-1"
                                  />
                                </div>
                              )}

                              {cancelRefundType !== 'none' && (
                                <p className="text-sm text-orange-600 mt-2">
                                  * ระบบจะบันทึกรายการคืนเงินอัตโนมัติ{invoices.length > 0 ? ' และออกใบลดหนี้' : ''}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                        <AlertDialogFooter>
                          <AlertDialogCancel>ไม่ยกเลิก</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={handleCancelEnrollment}
                            className="bg-red-500 hover:bg-red-600"
                            disabled={cancelling || !cancelReason.trim()}
                          >
                            {cancelling ? 'กำลังยกเลิก...' : 'ยืนยันการยกเลิก'}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </PermissionGuard>
                )}

                {/* Delete Option - Super Admin Only */}
                <PermissionGuard requiredRole={['super_admin']}>
                  <DropdownMenuSeparator />
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <DropdownMenuItem
                        className="text-red-600"
                        onSelect={(e) => e.preventDefault()}
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        ลบการลงทะเบียน
                      </DropdownMenuItem>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>ยืนยันการลบ</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                          <div className="space-y-2 text-sm text-muted-foreground">
                            <p>คุณแน่ใจหรือไม่ที่จะลบการลงทะเบียนของ {student.nickname} ({student.name})?</p>
                            <p className="font-medium text-red-600">ระบบจะลบข้อมูลทั้งหมดที่เกี่ยวข้อง:</p>
                            <ul className="list-disc pl-5 text-red-600">
                              <li>รายการชำระเงินทั้งหมด</li>
                              <li>ใบเสร็จ / ใบลดหนี้</li>
                              {enrollment?.status === 'active' && <li>คืนที่นั่งในคลาส</li>}
                            </ul>
                            <p className="font-medium">การกระทำนี้ไม่สามารถย้อนกลับได้</p>
                          </div>
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={handleDeleteEnrollment}
                          className="bg-red-500 hover:bg-red-600"
                          disabled={deleting}
                        >
                          {deleting ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              กำลังลบ...
                            </>
                          ) : (
                            'ลบการลงทะเบียน'
                          )}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </PermissionGuard>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {/* Phone: what is still due, first thing on the screen */}
      {canAddPayment && paymentRemaining > 0 && (
        <div className="enroll-due lg:hidden" data-tone="red">
          <span className="min-w-0">
            <span className="block font-medium">ค้างชำระ</span>
            <span className="num block text-2xl font-bold">{formatCurrency(paymentRemaining)}</span>
          </span>
          <span className="shrink-0 text-right text-foreground">
            <span className="block">ชำระแล้ว <span className="num">{formatCurrency(paymentTotalPaid)}</span></span>
            <span className="block">จาก <span className="num">{formatCurrency(enrollment.pricing.finalPrice)}</span></span>
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6 items-start">
        {/* Main sheet: who + which class + history */}
        <DetailPanel className="enroll-panel lg:col-span-2">
          <DetailSection title="นักเรียน" icon={GraduationCap}>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
              <StudentInfo
                student={{
                  name: student.name,
                  nickname: student.nickname,
                  birthdate: student.birthdate,
                  schoolName: student.schoolName,
                  gradeLevel: student.gradeLevel,
                }}
                size="lg"
              />
              <span className="text-gray-600">เพศ{student.gender === 'M' ? 'ชาย' : 'หญิง'}</span>
            </div>
            {(allergyText(student.allergies) || student.specialNeeds) && (
              <div className="space-y-2">
                {allergyText(student.allergies) && (
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-red-500 mt-1 shrink-0" />
                    <p><span className="font-medium text-red-600">ประวัติการแพ้: </span>{allergyText(student.allergies)}</p>
                  </div>
                )}
                {student.specialNeeds && (
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-orange-500 mt-1 shrink-0" />
                    <p><span className="font-medium text-orange-600">ความต้องการพิเศษ: </span>{student.specialNeeds}</p>
                  </div>
                )}
              </div>
            )}
          </DetailSection>

          <DetailSection title="ผู้ปกครอง" icon={User}>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
              <ParentInfo
                name={parent.displayName}
                phone={parent.phone}
                imageUrl={parent.pictureUrl}
                lineLinked={!!parent.lineUserId}
                href={`/parents/${parent.id}`}
                show={['phone', 'line']}
                size="lg"
              />
              {parent.emergencyPhone && (
                <span className="flex items-center gap-1.5 text-gray-600">
                  <Phone className="h-4 w-4 text-red-400" />
                  ฉุกเฉิน <span className="num">{parent.emergencyPhone}</span>
                </span>
              )}
              {parent.email && (
                <span className="flex items-center gap-1.5 text-gray-600">
                  <Mail className="h-4 w-4 text-gray-400" />
                  <span className="min-w-0 max-lg:break-all">{parent.email}</span>
                </span>
              )}
            </div>
          </DetailSection>

          <DetailSection title="คลาสเรียน" icon={School}>
            <div className="space-y-1">
              <p className="font-medium text-lg">{classData.name}</p>
              <p className="text-sm text-gray-500">รหัส: {classData.code}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {subject && <SubjectBadge name={subject.name} color={subject.color} size="sm" />}
              {subject?.level && <Pill tone="gray" size="sm">{subject.level}</Pill>}
              {branch && <BranchBadge branchId={branch.id} name={branch.name} size="sm" />}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <span className="flex items-center gap-2">
                <User className="h-4 w-4 text-gray-400" />
                ครู{teacher?.nickname || teacher?.name || '-'}
              </span>
              <span className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-400" />
                {classData.daysOfWeek.map(d => getDayName(d)).join(', ')}
              </span>
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-gray-400" />
                {classData.startTime?.substring(0, 5)} - {classData.endTime?.substring(0, 5)} น.
              </span>
              <span className="text-gray-600">
                {formatDate(classData.startDate)} ถึง {formatDate(classData.endDate)} ({classData.totalSessions} ครั้ง)
              </span>
            </div>
          </DetailSection>

          {/* Makeup Classes Summary */}
          {makeupClasses.length > 0 && (
            <DetailSection title={`เรียนชดเชย (${makeupClasses.length} ครั้ง)`} icon={CalendarClock}>
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="green">เสร็จสิ้นแล้ว {makeupClasses.filter(m => m.status === 'completed').length}</Pill>
                <Pill tone="amber">รอนัดเรียน {makeupClasses.filter(m => m.status === 'pending').length}</Pill>
                <Pill tone="blue">นัดแล้ว {makeupClasses.filter(m => m.status === 'scheduled').length}</Pill>
              </div>
            </DetailSection>
          )}

          {/* Cancellation info */}
          {enrollment.status === 'dropped' && enrollment.droppedReason && (
            <DetailSection title={<span className="text-red-600">เหตุผลที่ยกเลิก</span>} icon={XCircle}>
              <p>{enrollment.droppedReason}</p>
            </DetailSection>
          )}

          {enrollment.status === 'transferred' && enrollment.transferHistory && enrollment.transferHistory.length > 0 && (
            <DetailSection title="ประวัติการย้ายคลาส" icon={History}>
              <DetailRows>
                {enrollment.transferHistory.map((transfer, index) => (
                  <DetailRow key={index} dotClassName="bg-blue-500">
                    <p className="font-medium">ครั้งที่ {index + 1} · {formatDate(transfer.transferredAt, 'long')}</p>
                    <p className="text-gray-600">เหตุผล: {transfer.reason}</p>
                  </DetailRow>
                ))}
              </DetailRows>
            </DetailSection>
          )}
        </DetailPanel>

        {/* Side sheet: money + documents */}
        <DetailPanel className="enroll-panel">
          <DetailSection
            title="การชำระเงิน"
            icon={DollarSign}
            action={
              // Cancelled enrollment keeps a stale payment_status (audit) → show "-".
              enrollment.status === 'dropped' ? (
                <Pill tone="gray" size="sm">-</Pill>
              ) : (
                <Pill tone={paymentStatusTones[enrollment.payment.status] || 'gray'} size="sm">
                  {paymentStatusLabels[enrollment.payment.status as keyof typeof paymentStatusLabels] || enrollment.payment.status}
                </Pill>
              )
            }
          >
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-gray-500">ค่าเรียนปกติ</span>
                <span className="num">{formatCurrency(enrollment.pricing.originalPrice)}</span>
              </div>
              {enrollment.pricing.discount > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>
                    ส่วนลด
                    {enrollment.pricing.discountType === 'percentage'
                      ? ` (${enrollment.pricing.discount}%)`
                      : ''}
                  </span>
                  <span className="num">-{formatCurrency(
                    enrollment.pricing.discountType === 'percentage'
                      ? enrollment.pricing.originalPrice * (enrollment.pricing.discount / 100)
                      : enrollment.pricing.discount
                  )}</span>
                </div>
              )}
              {enrollment.pricing.promotionCode && (
                <div className="text-sm text-gray-500">
                  โปรโมชั่น: <span className="font-medium">{enrollment.pricing.promotionCode}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold">
                <span>ยอดที่ต้องชำระ</span>
                <span className="num">{formatCurrency(enrollment.pricing.finalPrice)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">ชำระแล้ว</span>
                <span className="num text-green-600 font-medium">{formatCurrency(paymentTotalPaid)}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>คงเหลือ</span>
                <span className={paymentRemaining <= 0 ? 'text-green-600' : 'text-red-600'}>
                  {paymentRemaining <= 0 ? (
                    <span className="flex items-center gap-1">
                      <CheckCircle className="h-4 w-4" /> ชำระครบแล้ว
                    </span>
                  ) : (
                    <span className="num">{formatCurrency(paymentRemaining)}</span>
                  )}
                </span>
              </div>
            </div>
          </DetailSection>

          {/* Receipts / tax invoices */}
          {invoices.length > 0 && (
            <DetailSection title="เอกสาร" icon={FileText}>
              <DetailRows>
                {invoices.map((inv: any) => {
                  const invPaid = inv.paid_amount || inv.total_amount || 0;
                  const isPartial = invPaid > 0 && invPaid < (inv.total_amount || 0);
                  const needsFix = inv.paid_amount > 0 && inv.total_amount > inv.paid_amount;
                  const docType = inv.documentType || 'receipt';
                  const isTaxInv = docType === 'tax-invoice' || docType === 'tax-invoice-receipt';
                  const isStandaloneTax = docType === 'tax-invoice';
                  const isReceipt = docType === 'receipt';
                  // Check if a tax invoice already exists referencing this receipt
                  const hasTaxUpgrade = isReceipt && invoices.some(
                    (other: any) => other.receipt_id === inv.id
                  );
                  // Can request tax invoice: company is VAT, this is a receipt, no existing tax upgrade
                  const canRequestTax = invoiceCompany?.isVatRegistered && isReceipt && !hasTaxUpgrade;

                  return (
                    <DetailRow
                      key={inv.id}
                      dotClassName={isTaxInv ? 'bg-blue-500' : 'bg-green-500'}
                      right={
                        <Tooltip label={isTaxInv ? 'พิมพ์ใบกำกับภาษี' : 'พิมพ์ใบเสร็จ'}>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={isTaxInv ? 'พิมพ์ใบกำกับภาษี' : 'พิมพ์ใบเสร็จ'}
                            onClick={() => handlePrintReceipt(inv.id)}
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                        </Tooltip>
                      }
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium">{inv.invoice_number}</span>
                        <span className="num font-semibold">{formatCurrency(invPaid)}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Pill tone={isTaxInv ? 'blue' : 'green'} size="sm">{isTaxInv ? 'ใบกำกับภาษี' : 'ใบเสร็จ'}</Pill>
                        {isPartial && <Pill tone="gray" size="sm">มัดจำ</Pill>}
                        {hasTaxUpgrade && <Pill tone="blue" size="sm">มีใบกำกับแล้ว</Pill>}
                      </div>
                      <p className="text-sm text-gray-500">
                        {formatDate(inv.issued_at || inv.created_at, 'short')}
                        {inv.payment_method && ` · ${paymentMethodLabels[inv.payment_method] || inv.payment_method}`}
                        {isStandaloneTax && inv.receipt_id && (() => {
                          const refRec = invoices.find((r: any) => r.id === inv.receipt_id);
                          return refRec ? ` · อ้างอิง: ${refRec.invoice_number}` : '';
                        })()}
                      </p>
                      {canRequestTax && (
                        <Button
                          variant="outline"
                          className="text-blue-600 border-blue-300 hover:bg-blue-50"
                          onClick={() => {
                            setSelectedInvoiceForTax(inv);
                            setShowRequestTaxInvoiceDialog(true);
                          }}
                        >
                          ขอใบกำกับภาษี
                        </Button>
                      )}
                      {needsFix && (
                        <div className="space-y-2">
                          <p className="text-sm text-orange-600">
                            ใบเสร็จยอดไม่ตรง (แสดง {formatCurrency(inv.total_amount)} แต่ชำระ {formatCurrency(inv.paid_amount)})
                          </p>
                          <Button
                            variant="outline"
                            className="text-orange-600 border-orange-300"
                            onClick={async () => {
                              try {
                                const paidAmt = inv.paid_amount || 0;
                                const updatedItems = (inv.items || []).map((item: any) => ({
                                  ...item,
                                  amount: (inv.items || []).length > 1
                                    ? Math.round(paidAmt / (inv.items || []).length)
                                    : paidAmt,
                                }));
                                await adminMutation({
                                  table: isReceipt ? 'receipts' : 'tax_invoices',
                                  operation: 'update',
                                  data: {
                                    items: updatedItems,
                                    subtotal: paidAmt,
                                    discount_amount: 0,
                                    discount_value: 0,
                                    total_amount: paidAmt,
                                  },
                                  match: { id: inv.id },
                                });
                                // Optimistic update
                                setInvoices(prev => prev.map(i =>
                                  i.id === inv.id
                                    ? { ...i, total_amount: paidAmt, subtotal: paidAmt, discount_amount: 0, discount_value: 0, items: updatedItems }
                                    : i
                                ));
                                toast.success('แก้ไขใบเสร็จเรียบร้อย');
                              } catch {
                                toast.error('ไม่สามารถแก้ไขใบเสร็จได้');
                              }
                            }}
                          >
                            แก้ไขยอด
                          </Button>
                        </div>
                      )}
                    </DetailRow>
                  );
                })}
              </DetailRows>
            </DetailSection>
          )}

          {/* Credit notes / refund notes + issue buttons */}
          {(creditNoteList.length > 0 || refundNoteList.length > 0 || (enrollment.status === 'dropped' && invoices.length > 0)) && (
            <DetailSection title="คืนเงิน" icon={RotateCcw}>
              {(creditNoteList.length > 0 || refundNoteList.length > 0) && (
                <DetailRows>
                  {[...creditNoteList, ...refundNoteList].map((cn: any) => {
                    const isRefundNote = cn.document_type === 'refund-note';
                    const label = isRefundNote ? 'พิมพ์ใบบันทึกคืนเงิน' : 'พิมพ์ใบลดหนี้';
                    return (
                      <DetailRow
                        key={cn.id}
                        dotClassName={isRefundNote ? 'bg-orange-500' : 'bg-red-500'}
                        right={
                          <Tooltip label={label}>
                            <Button variant="ghost" size="icon" aria-label={label} onClick={() => print.printCreditNote(cn.id)}>
                              <Printer className="h-4 w-4" />
                            </Button>
                          </Tooltip>
                        }
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium">{cn.credit_note_number}</span>
                          <span className={`num font-semibold ${isRefundNote ? 'text-orange-600' : 'text-red-600'}`}>
                            -{formatCurrency(cn.refund_amount)}
                          </span>
                          <Pill tone={isRefundNote ? 'orange' : 'red'} size="sm">
                            {isRefundNote ? 'ใบบันทึกคืนเงิน' : 'ใบลดหนี้'}
                          </Pill>
                        </div>
                        <p className="text-sm text-gray-500">
                          {formatDate(cn.issued_date || cn.created_at, 'short')}
                          {cn.reason && ` · ${cn.reason}`}
                        </p>
                      </DetailRow>
                    );
                  })}
                </DetailRows>
              )}

              {/* Issue Credit Note / Refund Note Buttons */}
              {enrollment.status === 'dropped' && (
                <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
                  <div className="space-y-2">
                    {/* VAT: ออกใบลดหนี้ */}
                    {invoices.some((d: any) => d.documentType === 'tax-invoice' || d.documentType === 'tax-invoice-receipt') && (
                      <Button
                        variant="outline"
                        className="w-full text-red-600 border-red-300 hover:bg-red-50"
                        onClick={() => setShowIssueCNDialog(true)}
                      >
                        <Printer className="h-4 w-4" />
                        ออกใบลดหนี้
                      </Button>
                    )}
                    {/* Non-VAT: ออกใบบันทึกคืนเงิน */}
                    {invoices.some((d: any) => d.documentType === 'receipt') && (
                      <Button
                        variant="outline"
                        className="w-full text-orange-600 border-orange-300 hover:bg-orange-50"
                        onClick={() => setShowIssueRNDialog(true)}
                      >
                        <Printer className="h-4 w-4" />
                        ออกใบบันทึกคืนเงิน
                      </Button>
                    )}
                  </div>
                </PermissionGuard>
              )}
            </DetailSection>
          )}
        </DetailPanel>
      </div>
      </div>

      {/* Add Payment Dialog */}
      <AddPaymentDialog
        open={showAddPaymentDialog}
        onOpenChange={setShowAddPaymentDialog}
        enrollmentId={enrollmentId}
        remaining={paymentRemaining}
        paymentSettings={paymentSettings}
        onSubmit={handleAddPayment}
      />

      {/* Print Dialogs (shared) */}
      <PrintDialogs print={print} />

      {/* Issue Credit Note Dialog */}
      <IssueCreditNoteDialog
        open={showIssueCNDialog}
        onOpenChange={setShowIssueCNDialog}
        enrollmentId={enrollmentId}
        branchId={enrollment.branchId}
        invoices={invoices.filter((d: any) => d.documentType === 'tax-invoice' || d.documentType === 'tax-invoice-receipt')}
        onSuccess={(creditNoteId) => {
          print.printCreditNote(creditNoteId);
          loadEnrollmentDetails();
        }}
      />

      {/* Issue Refund Note Dialog (non-VAT) */}
      <IssueRefundNoteDialog
        open={showIssueRNDialog}
        onOpenChange={setShowIssueRNDialog}
        enrollmentId={enrollmentId}
        branchId={enrollment.branchId}
        receipts={invoices.filter((d: any) => d.documentType === 'receipt')}
        onSuccess={(refundNoteId) => {
          print.printRefundNote(refundNoteId);
          loadEnrollmentDetails();
        }}
      />

      {/* Request Tax Invoice Dialog */}
      {selectedInvoiceForTax && (
        <RequestTaxInvoiceDialog
          open={showRequestTaxInvoiceDialog}
          onOpenChange={(open) => {
            setShowRequestTaxInvoiceDialog(open);
            if (!open) setSelectedInvoiceForTax(null);
          }}
          invoice={selectedInvoiceForTax}
          onSuccess={(taxInvoiceId) => {
            print.printReceipt(taxInvoiceId);
            loadEnrollmentDetails();
          }}
        />
      )}

      {/* Phone: the next step, always in reach */}
      {canAddPayment && (
        <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
          <div className="app-foot">
            <Button size="lg" className="min-w-0 flex-1" onClick={() => setShowAddPaymentDialog(true)}>
              <CreditCard className="size-5" />
              รับชำระเพิ่ม
            </Button>
          </div>
        </PermissionGuard>
      )}
    </div>
  );
}