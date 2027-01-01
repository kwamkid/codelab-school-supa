'use client';

import { useEffect, useRef, useState } from 'react';
import { Building2, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DetailPanel } from '@/components/ui/detail-panel';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, FieldGrid } from '@/components/ui/form-layout';
import { Input } from '@/components/ui/input';
import { SectionLoading } from '@/components/ui/loading';
import { PageHeader } from '@/components/ui/page-header';
import { Pill } from '@/components/ui/pill';
import { Section } from '@/components/ui/section';
import { Switch } from '@/components/ui/switch';
import { COMPANY_PREFIXES, prefixErrors, type CompanyPrefixes } from '@/lib/billing/prefixes';
import {
  getInvoiceCompanies,
  createInvoiceCompany,
  updateInvoiceCompany,
} from '@/lib/services/invoice-companies';
import { InvoiceCompany } from '@/types/models';

type CompanyAddress = NonNullable<InvoiceCompany['address']>;

interface CompanyFormData extends CompanyPrefixes {
  name: string;
  taxId: string;
  address: CompanyAddress;
  branchLabel: string;
  phone: string;
  email: string;
  isVatRegistered: boolean;
}

const DEFAULT_FORM: CompanyFormData = {
  name: '',
  taxId: '',
  address: { houseNumber: '', street: '', subDistrict: '', district: '', province: '', postalCode: '' },
  branchLabel: 'สำนักงานใหญ่',
  phone: '',
  email: '',
  quotationPrefix: 'QT',
  billPrefix: 'INV',
  invoicePrefix: 'REC',
  taxInvoicePrefix: 'TAX',
  creditNotePrefix: 'CN',
  refundNotePrefix: 'RN',
  isVatRegistered: false,
};

const ADDRESS_FIELDS: { key: keyof CompanyAddress; label: string }[] = [
  { key: 'houseNumber', label: 'บ้านเลขที่' },
  { key: 'street', label: 'ถนน' },
  { key: 'subDistrict', label: 'แขวง/ตำบล' },
  { key: 'district', label: 'เขต/อำเภอ' },
  { key: 'province', label: 'จังหวัด' },
  { key: 'postalCode', label: 'รหัสไปรษณีย์' },
];

/** "2701" = the part of a paper number that says year + month */
const numberMonth = () => {
  const d = new Date();
  return `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function InvoiceCompanySettingsPage() {
  const [companies, setCompanies] = useState<InvoiceCompany[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<CompanyFormData>({ ...DEFAULT_FORM });
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const set = (patch: Partial<CompanyFormData>) => setFormData(prev => ({ ...prev, ...patch }));
  const errors = prefixErrors(formData);

  useEffect(() => {
    loadCompanies();
  }, []);

  const loadCompanies = async () => {
    try {
      const data = await getInvoiceCompanies();
      setCompanies(data);
    } catch (error) {
      console.error('Error loading companies:', error);
      toast.error('ไม่สามารถโหลดข้อมูลบริษัทได้');
    } finally {
      setLoading(false);
    }
  };

  const openCreateDialog = () => {
    setEditingId(null);
    setFormData({ ...DEFAULT_FORM });
    setDialogOpen(true);
  };

  const openEditDialog = (company: InvoiceCompany) => {
    setEditingId(company.id);
    setFormData({
      name: company.name,
      taxId: company.taxId || '',
      address: { ...DEFAULT_FORM.address, ...company.address },
      branchLabel: company.branchLabel || 'สำนักงานใหญ่',
      phone: company.phone || '',
      email: company.email || '',
      quotationPrefix: company.quotationPrefix,
      billPrefix: company.billPrefix,
      invoicePrefix: company.invoicePrefix,
      taxInvoicePrefix: company.taxInvoicePrefix,
      creditNotePrefix: company.creditNotePrefix || 'CN',
      refundNotePrefix: company.refundNotePrefix || 'RN',
      isVatRegistered: company.isVatRegistered || false,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    if (!formData.name.trim()) {
      toast.error('กรุณากรอกชื่อบริษัท');
      return;
    }
    const firstError = Object.values(errors)[0];
    if (firstError) {
      toast.error(`ตัวย่อเลขเอกสาร: ${firstError}`);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const data = {
        ...formData,
        name: formData.name.trim(),
        taxId: formData.taxId || undefined,
        phone: formData.phone || undefined,
        email: formData.email || undefined,
      };
      if (editingId) {
        await updateInvoiceCompany(editingId, data);
        toast.success('บันทึกข้อมูลบริษัทแล้ว');
      } else {
        await createInvoiceCompany(data);
        toast.success('เพิ่มบริษัทใหม่แล้ว');
      }
      setDialogOpen(false);
      loadCompanies();
    } catch (error) {
      console.error('Error saving company:', error);
      toast.error('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleToggleActive = async (company: InvoiceCompany) => {
    try {
      await updateInvoiceCompany(company.id, { isActive: !company.isActive });
      loadCompanies();
      toast.success(company.isActive ? 'ปิดการใช้งานบริษัท' : 'เปิดการใช้งานบริษัท');
    } catch {
      toast.error('ไม่สามารถเปลี่ยนสถานะได้');
    }
  };

  if (loading) return <SectionLoading />;

  const addButton = (
    <Button onClick={openCreateDialog}>
      <Plus className="mr-2 h-5 w-5" />
      เพิ่มบริษัท
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="ตั้งค่าบริษัท (ออกบิล)"
        description="บริษัทที่ใช้ออกใบเสร็จและใบกำกับภาษี ผูกหลายสาขากับบริษัทเดียวกันได้"
        icon={Building2}
        action={addButton}
      />

      {companies.length === 0 ? (
        <EmptyState icon={Building2} title="ยังไม่มีบริษัท" description="เพิ่มบริษัทแรกเพื่อเริ่มออกเอกสาร" action={addButton} />
      ) : (
        <DetailPanel>
          {companies.map(company => (
            <div key={company.id} className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-6">
              <div className="min-w-0 flex-[1_1_18rem] space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold">{company.name}</h2>
                  {company.isVatRegistered && <Pill tone="blue">จด VAT</Pill>}
                  {!company.isActive && <Pill tone="gray">ปิดใช้งาน</Pill>}
                </div>
                <p className="text-muted-foreground">
                  {[
                    company.branchLabel,
                    company.taxId && `เลขผู้เสียภาษี ${company.taxId}`,
                    company.phone && `โทร ${company.phone}`,
                  ].filter(Boolean).join(' · ')}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  {COMPANY_PREFIXES.map(p => (
                    <span key={p.key}>
                      {p.label} <span className="num font-medium text-foreground">{company[p.key]}</span>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  checked={company.isActive}
                  onCheckedChange={() => handleToggleActive(company)}
                  aria-label={`เปิดใช้งาน ${company.name}`}
                />
                <Button variant="outline" onClick={() => openEditDialog(company)}>
                  <Pencil className="mr-2 h-4 w-4" />
                  แก้ไข
                </Button>
              </div>
            </div>
          ))}
        </DetailPanel>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? 'แก้ไขบริษัท' : 'เพิ่มบริษัทใหม่'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-6">
            <FieldGrid>
              <Field label="ชื่อบริษัท" required span="full">
                <Input value={formData.name} onChange={e => set({ name: e.target.value })} placeholder="บริษัท xxx จำกัด" />
              </Field>
              <Field label="เลขผู้เสียภาษี (13 หลัก)">
                <Input value={formData.taxId} onChange={e => set({ taxId: e.target.value })} inputMode="numeric" maxLength={13} />
              </Field>
              <Field label="สาขาบริษัท">
                <Input value={formData.branchLabel} onChange={e => set({ branchLabel: e.target.value })} placeholder="สำนักงานใหญ่" />
              </Field>
              <Field label="โทรศัพท์">
                <Input value={formData.phone} onChange={e => set({ phone: e.target.value })} inputMode="tel" />
              </Field>
              <Field label="อีเมล">
                <Input value={formData.email} onChange={e => set({ email: e.target.value })} inputMode="email" />
              </Field>
              <label className="col-span-full flex cursor-pointer items-start gap-3">
                <Checkbox className="mt-1" checked={formData.isVatRegistered} onCheckedChange={v => set({ isVatRegistered: !!v })} />
                <span>
                  <span className="block font-medium">จดทะเบียนภาษีมูลค่าเพิ่ม (VAT)</span>
                  <span className="block text-sm text-muted-foreground">ออกใบกำกับภาษี และแสดง VAT 7% ในเอกสาร</span>
                </span>
              </label>
            </FieldGrid>

            <Section title="ตัวย่อเลขเอกสาร" description="มีผลกับเอกสารที่ออกหลังจากนี้ ใบที่ออกไปแล้วใช้เลขเดิม">
              <FieldGrid>
                {COMPANY_PREFIXES.map(p => (
                  <Field
                    key={p.key}
                    label={p.label}
                    required
                    error={errors[p.key]}
                    hint={<>เช่น <span className="num">{formData[p.key]}-{numberMonth()}-0001</span></>}
                  >
                    <Input
                      value={formData[p.key]}
                      onChange={e => set({ [p.key]: e.target.value.toUpperCase().trim() } as Partial<CompanyPrefixes>)}
                      maxLength={10}
                    />
                  </Field>
                ))}
              </FieldGrid>
            </Section>

            <Section title="ที่อยู่บริษัท">
              <FieldGrid>
                {ADDRESS_FIELDS.map(f => (
                  <Field key={f.key} label={f.label}>
                    <Input
                      value={formData.address[f.key] || ''}
                      onChange={e => set({ address: { ...formData.address, [f.key]: e.target.value } })}
                    />
                  </Field>
                ))}
              </FieldGrid>
            </Section>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>ยกเลิก</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'กำลังบันทึก...' : editingId ? 'บันทึกการแก้ไข' : 'เพิ่มบริษัท'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
