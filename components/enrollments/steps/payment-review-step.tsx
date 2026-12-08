'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip } from '@/components/ui/tooltip';
import { SubjectBadge } from '@/components/ui/subject-badge';
import { BranchBadge } from '@/components/ui/branch-badge';
import { DetailRows, DetailRow } from '@/components/ui/detail-panel';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { FormSheet, FormSection, FieldGrid, Field, FormActions } from '@/components/ui/form-layout';
import { ChevronLeft, Loader2, CheckCircle, FileText, AlertCircle, Pencil, X, User, Mail, MapPin, BookOpen, Tag, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { StepProps } from '../enrollment-types';
import { getClass } from '@/lib/services/classes';
import { getSubject } from '@/lib/services/subjects';
import { getBranch } from '@/lib/services/branches';
import { getBranchPaymentSettings } from '@/lib/services/branch-payment-settings';
import { Class, Subject, Branch, PaymentMethod, PaymentType, BranchPaymentSettings, InvoiceCompany } from '@/types/models';
import { getInvoiceCompany } from '@/lib/services/invoice-companies';
import { formatCurrency, getDayName, formatDate, cn } from '@/lib/utils';
import PaymentMethodSelector from '../payment/payment-method-selector';

const TYPE_CONFIG: Record<string, { label: string; description: string }> = {
  full: { label: 'เต็มจำนวน', description: 'ชำระครบทั้งหมด' },
  deposit: { label: 'มัดจำ', description: 'จ่ายบางส่วนก่อน' },
};

interface ClassInfo {
  classData: Class;
  subject: Subject | null;
}

export default function PaymentReviewStep({ formData, setFormData, onBack }: StepProps & {
  onSubmit: () => void;
  submitting: boolean;
}) {
  const [classInfoMap, setClassInfoMap] = useState<Record<string, ClassInfo>>({});
  const [enabledMethods, setEnabledMethods] = useState<PaymentMethod[]>(['cash', 'bank_transfer']);
  const [paymentSettings, setPaymentSettings] = useState<BranchPaymentSettings | null>(null);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [invoiceCompany, setInvoiceCompany] = useState<InvoiceCompany | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBankIndex, setSelectedBankIndex] = useState<number>(0);
  const [editingCustomer, setEditingCustomer] = useState(false);


  const props = arguments[0] as StepProps & { onSubmit: () => void; submitting: boolean };

  useEffect(() => {
    loadData();
  }, []);

  // Auto-fill billing name + address from parent on mount
  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      billingName: prev.billingName || prev.parentName,
      billingAddress: prev.billingAddress.houseNumber ? prev.billingAddress : { ...prev.address },
    }));
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const uniqueClassIds = [...new Set(formData.students.map(s => s.classId).filter(Boolean))];
      const classInfos: Record<string, ClassInfo> = {};

      await Promise.all(
        uniqueClassIds.map(async classId => {
          const classData = await getClass(classId);
          if (classData) {
            const subject = await getSubject(classData.subjectId);
            classInfos[classId] = { classData, subject: subject || null };
          }
        })
      );
      setClassInfoMap(classInfos);

      if (formData.branchId) {
        const [settings, branchData] = await Promise.all([
          getBranchPaymentSettings(formData.branchId),
          getBranch(formData.branchId),
        ]);
        setPaymentSettings(settings);
        setEnabledMethods(settings.enabledMethods);
        setBranch(branchData);
        if (branchData?.invoiceCompanyId) {
          const company = await getInvoiceCompany(branchData.invoiceCompanyId);
          setInvoiceCompany(company);
          // If company is not VAT registered, reset tax invoice fields
          if (!company?.isVatRegistered) {
            setFormData(prev => ({ ...prev, wantTaxInvoice: false }));
          }
        }
        if (!settings.enabledMethods.includes(formData.paymentMethod)) {
          setFormData(prev => ({ ...prev, paymentMethod: settings.enabledMethods[0] || 'cash' }));
        }
      }
    } catch (error) {
      console.error('Error loading review data:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculateTotals = () => {
    let totalOriginal = 0;
    let totalFinal = 0;

    formData.students.forEach(student => {
      const info = classInfoMap[student.classId];
      if (info) {
        const originalPrice = info.classData.pricing.totalPrice;
        totalOriginal += originalPrice;
        let discountAmount = 0;
        if (formData.discountType === 'percentage') {
          discountAmount = (originalPrice * formData.discount) / 100;
        } else {
          discountAmount = formData.discount;
        }
        totalFinal += Math.max(0, originalPrice - discountAmount);
      }
    });

    return { totalOriginal, totalFinal, totalDiscount: totalOriginal - totalFinal };
  };

  const { totalOriginal, totalFinal, totalDiscount } = calculateTotals();

  const formatAddress = (addr: typeof formData.address) => {
    const parts = [addr.houseNumber, addr.street, addr.subDistrict, addr.district, addr.province, addr.postalCode].filter(Boolean);
    return parts.join(' ') || '-';
  };

  const setParentAddress = (field: keyof typeof formData.address, value: string) => {
    setFormData(prev => ({ ...prev, address: { ...prev.address, [field]: value } }));
  };

  const updateBillingAddress = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      billingAddress: { ...prev.billingAddress, [field]: value },
    }));
  };

  const isReadyToSubmit = !!formData.paymentMethod && !!formData.paymentType;

  // Collect missing items for validation message
  const missingItems: string[] = [];
  if (!formData.paymentMethod) missingItems.push('วิธีชำระเงิน');
  if (!formData.paymentType) missingItems.push('ประเภทการชำระ');

  if (loading) {
    return <div className="text-center py-8"><Loader2 className="h-8 w-8 animate-spin mx-auto" /></div>;
  }

  return (
    <div className="space-y-4">
      {/* ===== 2 columns: Left (invoice + customer + order) / Right (billing + payment) ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">

        {/* LEFT: invoice header, customer, order items, discount, summary */}
        <FormSheet>
          <FormSection
            title="ใบเรียกเก็บเงิน"
            icon={FileText}
            description={`วันที่ ${formatDate(new Date(), 'long')}`}
            action={formData.branchId ? <BranchBadge branchId={formData.branchId} name={branch?.name} /> : undefined}
          >
            {(branch?.address || branch?.phone) && (
              <p className="text-sm text-gray-500">
                {branch?.address}
                {branch?.address && branch?.phone && ' · '}
                {branch?.phone && <span className="num">โทร. {branch.phone}</span>}
              </p>
            )}
          </FormSection>

          {/* Customer info */}
          <FormSection
            title="ข้อมูลลูกค้า"
            icon={User}
            action={
              <Button variant="ghost" onClick={() => setEditingCustomer(!editingCustomer)} className="text-gray-500">
                {editingCustomer ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                {editingCustomer ? 'ปิด' : 'แก้ไข'}
              </Button>
            }
          >
            {editingCustomer ? (
              <FieldGrid>
                <Field label="ชื่อผู้ปกครอง">
                  <Input
                    value={formData.parentName}
                    onChange={e => setFormData(prev => ({ ...prev, parentName: e.target.value }))}
                  />
                </Field>
                <Field label="เบอร์โทร">
                  <Input
                    value={formData.parentPhone}
                    onChange={e => setFormData(prev => ({ ...prev, parentPhone: e.target.value }))}
                  />
                </Field>
                <Field label="อีเมล" span={2}>
                  <Input
                    value={formData.parentEmail}
                    onChange={e => setFormData(prev => ({ ...prev, parentEmail: e.target.value }))}
                  />
                </Field>
                <Field label="บ้านเลขที่">
                  <Input value={formData.address.houseNumber} onChange={e => setParentAddress('houseNumber', e.target.value)} />
                </Field>
                <Field label="ถนน">
                  <Input value={formData.address.street} onChange={e => setParentAddress('street', e.target.value)} />
                </Field>
                <Field label="แขวง/ตำบล">
                  <Input value={formData.address.subDistrict} onChange={e => setParentAddress('subDistrict', e.target.value)} />
                </Field>
                <Field label="เขต/อำเภอ">
                  <Input value={formData.address.district} onChange={e => setParentAddress('district', e.target.value)} />
                </Field>
                <Field label="จังหวัด">
                  <Input value={formData.address.province} onChange={e => setParentAddress('province', e.target.value)} />
                </Field>
                <Field label="รหัสไปรษณีย์">
                  <Input value={formData.address.postalCode} onChange={e => setParentAddress('postalCode', e.target.value)} />
                </Field>
              </FieldGrid>
            ) : (
              <div className="space-y-2">
                <ParentInfo name={formData.parentName} phone={formData.parentPhone} size="lg" />
                {formData.parentEmail && (
                  <p className="flex items-center gap-1.5 text-gray-600">
                    <Mail className="h-4 w-4 text-gray-400" />
                    {formData.parentEmail}
                  </p>
                )}
                <p className="flex items-start gap-1.5 text-gray-600">
                  <MapPin className="mt-1 h-4 w-4 shrink-0 text-gray-400" />
                  {formatAddress(formData.address)}
                </p>
              </div>
            )}
          </FormSection>

          {/* Line items */}
          <FormSection title="รายการ" icon={BookOpen}>
            <DetailRows>
              {formData.students.map((student, index) => {
                const info = classInfoMap[student.classId];
                if (!info) return null;
                return (
                  <DetailRow
                    key={index}
                    dotClassName="bg-green-500"
                    right={<span className="num font-medium">{formatCurrency(info.classData.pricing.totalPrice)}</span>}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{info.classData.name}</span>
                      {info.subject && <SubjectBadge name={info.subject.name} color={info.subject.color} size="sm" />}
                    </div>
                    <StudentInfo
                      student={{ name: student.name, nickname: student.nickname, birthdate: student.birthdate || null }}
                      show={['nickname', 'age']}
                      size="sm"
                    />
                    <p className="num text-sm text-gray-500">
                      {info.classData.daysOfWeek.map(d => getDayName(d)).join(', ')} · {info.classData.startTime?.slice(0, 5)} - {info.classData.endTime?.slice(0, 5)}
                    </p>
                  </DetailRow>
                );
              })}
            </DetailRows>
          </FormSection>

          {/* Discount & promotion */}
          <FormSection title="ส่วนลดและโปรโมชั่น" icon={Tag}>
            <FieldGrid>
              <Field label="ส่วนลด">
                <div className="flex">
                  <Input
                    type="number"
                    value={formData.discount || ''}
                    onChange={e => setFormData(prev => ({ ...prev, discount: parseFloat(e.target.value) || 0 }))}
                    placeholder="0"
                    className="rounded-r-none"
                    min="0"
                  />
                  <Tooltip label="สลับ เปอร์เซ็นต์ / บาท">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setFormData(prev => ({
                        ...prev,
                        discountType: prev.discountType === 'percentage' ? 'fixed' : 'percentage',
                      }))}
                      className="shrink-0 rounded-l-none font-medium"
                    >
                      {formData.discountType === 'percentage' ? '%' : '฿'}
                    </Button>
                  </Tooltip>
                </div>
              </Field>
              <Field label="รหัสโปรโมชั่น">
                <Input
                  value={formData.promotionCode}
                  onChange={e => setFormData(prev => ({ ...prev, promotionCode: e.target.value }))}
                  placeholder="TRIAL5"
                />
              </Field>
            </FieldGrid>
          </FormSection>

          {/* Summary */}
          <FormSection className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-500">ค่าเรียนรวม</span>
              <span className="num">{formatCurrency(totalOriginal)}</span>
            </div>
            {totalDiscount > 0 && (
              <div className="flex justify-between text-green-600">
                <span>ส่วนลด</span>
                <span className="num">-{formatCurrency(totalDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t pt-3 text-xl font-bold">
              <span>ยอดรวมสุทธิ</span>
              <span className="num">{formatCurrency(totalFinal)}</span>
            </div>
          </FormSection>
        </FormSheet>

        {/* RIGHT: Billing + Payment */}
        <FormSheet>
          {/* Billing / Tax invoice — only show for VAT-registered companies */}
          {invoiceCompany?.isVatRegistered && (
            <FormSection>
              <div className="flex flex-wrap items-center gap-2">
                <Checkbox
                  id="wantTaxInvoice"
                  checked={formData.wantTaxInvoice || formData.billingType === 'company'}
                  onCheckedChange={(checked) => {
                    if (!checked) {
                      setFormData(prev => ({ ...prev, wantTaxInvoice: false, billingType: 'personal' }));
                    } else {
                      setFormData(prev => ({ ...prev, wantTaxInvoice: true }));
                    }
                  }}
                />
                <Label htmlFor="wantTaxInvoice" className="text-lg font-semibold cursor-pointer">
                  ระบุข้อมูลออกใบกำกับภาษี
                </Label>
                <span className="text-sm text-gray-500">(ถ้าไม่ระบุ จะใช้ชื่อ-ที่อยู่ผู้ปกครอง)</span>
              </div>

              {/* Show billing form only when checked */}
              {(formData.wantTaxInvoice || formData.billingType === 'company') && (
                <div className="space-y-4">
                  {/* Billing type toggle */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={formData.billingType === 'personal' ? 'default' : 'outline'}
                      onClick={() => setFormData(prev => ({
                        ...prev,
                        billingType: 'personal',
                        billingName: prev.billingName || prev.parentName,
                      }))}
                    >
                      บุคคลธรรมดา
                    </Button>
                    <Button
                      type="button"
                      variant={formData.billingType === 'company' ? 'default' : 'outline'}
                      onClick={() => setFormData(prev => ({
                        ...prev,
                        billingType: 'company',
                        wantTaxInvoice: true,
                        billingName: prev.billingType === 'personal' ? '' : prev.billingName,
                      }))}
                    >
                      นิติบุคคล / บริษัท
                    </Button>
                  </div>

                  <FieldGrid>
                    <Field label={formData.billingType === 'company' ? 'ชื่อบริษัท / นิติบุคคล' : 'ชื่อออกบิล'} span={2}>
                      <Input
                        value={formData.billingName}
                        onChange={e => setFormData(prev => ({ ...prev, billingName: e.target.value }))}
                        placeholder={formData.billingType === 'company' ? 'บริษัท xxx จำกัด' : ''}
                      />
                    </Field>
                    <Field label="เลขประจำตัวผู้เสียภาษี" span={formData.billingType === 'company' ? undefined : 2}>
                      <Input
                        value={formData.taxId}
                        onChange={e => setFormData(prev => ({ ...prev, taxId: e.target.value }))}
                        placeholder="13 หลัก"
                        maxLength={13}
                      />
                    </Field>
                    {formData.billingType === 'company' && (
                      <Field label="สาขา">
                        <Input
                          value={formData.companyBranch}
                          onChange={e => setFormData(prev => ({ ...prev, companyBranch: e.target.value }))}
                          placeholder="สำนักงานใหญ่"
                        />
                      </Field>
                    )}
                    <Field label="บ้านเลขที่">
                      <Input value={formData.billingAddress.houseNumber} onChange={e => updateBillingAddress('houseNumber', e.target.value)} />
                    </Field>
                    <Field label="ถนน">
                      <Input value={formData.billingAddress.street} onChange={e => updateBillingAddress('street', e.target.value)} />
                    </Field>
                    <Field label="แขวง/ตำบล">
                      <Input value={formData.billingAddress.subDistrict} onChange={e => updateBillingAddress('subDistrict', e.target.value)} />
                    </Field>
                    <Field label="เขต/อำเภอ">
                      <Input value={formData.billingAddress.district} onChange={e => updateBillingAddress('district', e.target.value)} />
                    </Field>
                    <Field label="จังหวัด">
                      <Input value={formData.billingAddress.province} onChange={e => updateBillingAddress('province', e.target.value)} />
                    </Field>
                    <Field label="รหัสไปรษณีย์">
                      <Input value={formData.billingAddress.postalCode} onChange={e => updateBillingAddress('postalCode', e.target.value)} />
                    </Field>
                  </FieldGrid>
                </div>
              )}
            </FormSection>
          )}

          {/* Payment */}
          <FormSection title="ชำระเงิน" icon={Wallet}>
            {paymentSettings && (
              <PaymentMethodSelector
                selectedMethod={formData.paymentMethod}
                onMethodChange={m => setFormData(prev => ({ ...prev, paymentMethod: m }))}
                paymentSettings={paymentSettings}
                colorScheme="red"
                gridCols="grid-cols-3 sm:grid-cols-5"
                label="วิธีชำระ"
                selectedBankIndex={selectedBankIndex}
                onBankIndexChange={setSelectedBankIndex}
              />
            )}

            {/* Payment type buttons */}
            <Field label="ประเภท">
              <div className="grid grid-cols-2 gap-2">
                {(['full', 'deposit'] as const).map(t => {
                  const config = TYPE_CONFIG[t];
                  const isActive = formData.paymentType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setFormData(prev => ({
                          ...prev,
                          paymentType: t,
                          initialPaymentAmount: t === 'full' ? totalFinal : prev.initialPaymentAmount,
                        }));
                        if (t === 'deposit') {
                          setTimeout(() => {
                            const el = document.getElementById('payment-amount-input') as HTMLInputElement;
                            if (el) { el.focus(); el.select(); }
                          }, 50);
                        }
                      }}
                      className={cn(
                        'press-flat rounded-lg border-2 p-3 text-left transition-all',
                        isActive
                          ? 'border-red-500 bg-red-600 text-white'
                          : 'border-gray-200 text-gray-700 hover:border-red-300 hover:bg-red-50'
                      )}
                    >
                      <p className="font-bold">{config.label}</p>
                      <p className={cn('text-sm', isActive ? 'text-red-100' : 'text-gray-500')}>{config.description}</p>
                    </button>
                  );
                })}
              </div>
            </Field>

            {/* Amount input */}
            {formData.paymentType && (
              <Field label={formData.paymentType === 'full' ? 'ยอดชำระ' : 'ยอดชำระครั้งแรก'}>
                <div className="flex items-center gap-3">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xl font-bold text-gray-400">฿</span>
                    <Input
                      id="payment-amount-input"
                      type="number"
                      value={formData.initialPaymentAmount || ''}
                      onChange={e => setFormData(prev => ({ ...prev, initialPaymentAmount: parseFloat(e.target.value) || 0 }))}
                      placeholder="0"
                      className="num text-2xl font-bold pl-10 h-14 text-right"
                      min="0"
                    />
                  </div>
                  {formData.paymentType === 'full' && formData.initialPaymentAmount !== totalFinal && (
                    <Button
                      type="button"
                      size="lg"
                      className="shrink-0"
                      onClick={() => setFormData(prev => ({ ...prev, initialPaymentAmount: totalFinal }))}
                    >
                      เต็มจำนวน
                    </Button>
                  )}
                </div>
              </Field>
            )}

            {/* Summary bar */}
            {formData.initialPaymentAmount > 0 && (
              <div className={cn(
                'space-y-1 rounded-lg p-4 text-white',
                formData.initialPaymentAmount >= totalFinal ? 'bg-green-600' : 'bg-red-700'
              )}>
                <div className="flex justify-between items-center">
                  <span>ชำระ{formData.paymentType === 'full' ? '' : 'ครั้งแรก'}</span>
                  <span className="num text-xl font-bold">{formatCurrency(formData.initialPaymentAmount)}</span>
                </div>
                {formData.initialPaymentAmount < totalFinal && (
                  <div className="flex justify-between text-red-100">
                    <span>คงเหลือ</span>
                    <span className="num font-medium">{formatCurrency(totalFinal - formData.initialPaymentAmount)}</span>
                  </div>
                )}
              </div>
            )}
          </FormSection>
        </FormSheet>
      </div>

      {/* Invoice footer */}
      <p className="text-center text-sm text-gray-400">
        เอกสารนี้ออกโดยระบบ CodeLab School | {formatDate(new Date(), 'long')}
      </p>

      {/* Navigation */}
      <FormActions className="justify-between">
        <Button variant="outline" onClick={onBack}>
          <ChevronLeft className="h-4 w-4" />
          ย้อนกลับ
        </Button>
        {/* Validation message when not ready */}
        {!isReadyToSubmit && (
          <span className="flex items-center gap-2 text-amber-600">
            <AlertCircle className="h-5 w-5 shrink-0" />
            กรุณาเลือก{missingItems.join(' และ ')}ก่อนยืนยัน
          </span>
        )}
        {isReadyToSubmit && (
          <Button
            onClick={() => props.onSubmit()}
            disabled={props.submitting}
            className="bg-green-600 hover:bg-green-700 px-8"
          >
            {props.submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                กำลังบันทึก...
              </>
            ) : (
              <>
                <CheckCircle className="h-4 w-4" />
                ยืนยันลงทะเบียน
              </>
            )}
          </Button>
        )}
      </FormActions>
    </div>
  );
}
