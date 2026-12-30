'use client';
import { authFetch } from '@/lib/auth-fetch'

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Parent, Branch } from '@/types/models';
import { createParent, updateParent, checkParentPhoneExists } from '@/lib/services/parents';
import { getActiveBranches } from '@/lib/services/branches';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormSelect } from '@/components/ui/form-select';
import { ProvinceCombobox } from '@/components/ui/province-combobox';
import { FormSheet, FormSection, FieldGrid, Field, FormActions } from '@/components/ui/form-layout';
import { toast } from 'sonner';
import { Loader2, Save, X, User, MapPin, MessageCircle } from 'lucide-react';
import Link from 'next/link';

interface ParentFormProps {
  parent?: Parent;
  isEdit?: boolean;
}

export default function ParentForm({ parent, isEdit = false }: ParentFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  
  const [formData, setFormData] = useState({
    displayName: parent?.displayName || '',
    phone: parent?.phone || '',
    emergencyPhone: parent?.emergencyPhone || '',
    email: parent?.email || '',
    lineUserId: parent?.lineUserId || '',
    pictureUrl: parent?.pictureUrl || '',
    preferredBranchId: parent?.preferredBranchId || '',
    address: {
      houseNumber: parent?.address?.houseNumber || '',
      street: parent?.address?.street || '',
      subDistrict: parent?.address?.subDistrict || '',
      district: parent?.address?.district || '',
      province: parent?.address?.province || '',
      postalCode: parent?.address?.postalCode || '',
    }
  });

  useEffect(() => {
    loadBranches();
  }, []);

  const loadBranches = async () => {
    try {
      const data = await getActiveBranches();
      setBranches(data);
    } catch (error) {
      console.error('Error loading branches:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate
    if (!formData.displayName || !formData.phone) {
      toast.error('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน');
      return;
    }

    // Validate phone format
    const phoneRegex = /^[0-9]{9,10}$/;
    const cleanPhone = formData.phone.replace(/-/g, '');
    if (!phoneRegex.test(cleanPhone)) {
      toast.error('เบอร์โทรศัพท์ไม่ถูกต้อง');
      return;
    }

    // Validate emergency phone if provided
    if (formData.emergencyPhone) {
      const cleanEmergencyPhone = formData.emergencyPhone.replace(/-/g, '');
      if (!phoneRegex.test(cleanEmergencyPhone)) {
        toast.error('เบอร์โทรฉุกเฉินไม่ถูกต้อง');
        return;
      }
    }

    // Validate email format if provided
    if (formData.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email)) {
        toast.error('อีเมลไม่ถูกต้อง');
        return;
      }
    }

    // Validate address if any field is filled
    const hasAddressData = Object.values(formData.address).some(value => value.trim() !== '');
    if (hasAddressData) {
      if (!formData.address.houseNumber || !formData.address.subDistrict || 
          !formData.address.district || !formData.address.province) {
        toast.error('กรุณากรอกข้อมูลที่อยู่ให้ครบถ้วน (บ้านเลขที่, แขวง/ตำบล, เขต/อำเภอ, จังหวัด)');
        return;
      }
    }

    setLoading(true);

    try {
      // Check if phone already exists
      const phoneExists = await checkParentPhoneExists(
        cleanPhone,
        isEdit ? parent?.id : undefined
      );

      if (phoneExists) {
        toast.error('เบอร์โทรศัพท์นี้มีอยู่ในระบบแล้ว');
        setLoading(false);
        return;
      }

      const parentData: Omit<Parent, 'id' | 'createdAt' | 'lastLoginAt'> = {
        displayName: formData.displayName,
        phone: cleanPhone,
        ...(formData.emergencyPhone && { emergencyPhone: formData.emergencyPhone.replace(/-/g, '') }),
        ...(formData.email && { email: formData.email }),
        ...(formData.lineUserId && { lineUserId: formData.lineUserId }),
        ...(formData.pictureUrl && { pictureUrl: formData.pictureUrl }),
        ...(formData.preferredBranchId && { preferredBranchId: formData.preferredBranchId }),
        ...(hasAddressData && { address: formData.address }),
      };

      if (isEdit && parent?.id) {
        await updateParent(parent.id, parentData);
        toast.success('อัปเดตข้อมูลผู้ปกครองเรียบร้อยแล้ว');
        router.push(`/parents/${parent.id}`);
      } else {
        const newParentId = await createParent(parentData);

        // Fire FB conversion event for new member
        try {
          await authFetch('/api/fb/send-conversion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event_type: 'register',
              phone: cleanPhone,
              email: formData.email || undefined,
              member_id: newParentId,
              entity_id: newParentId,
              branch_id: formData.preferredBranchId || undefined,
            }),
          });
        } catch (fbErr) {
          console.error('[FB CAPI] Admin register event error:', fbErr);
        }

        toast.success('เพิ่มผู้ปกครองใหม่เรียบร้อยแล้ว');
        router.push(`/parents/${newParentId}`);
      }
    } catch (error) {
      console.error('Error saving parent:', error);
      toast.error(isEdit ? 'ไม่สามารถอัปเดตข้อมูลได้' : 'ไม่สามารถเพิ่มผู้ปกครองได้');
    } finally {
      setLoading(false);
    }
  };

  const setAddress = (key: keyof typeof formData.address, value: string) =>
    setFormData({ ...formData, address: { ...formData.address, [key]: value } });

  return (
    <form onSubmit={handleSubmit} className="lg:mx-auto lg:max-w-3xl">
      <div className="space-y-4">
      <FormSheet className="app-panel">
        <FormSection title="ข้อมูลผู้ปกครอง" icon={User}>
          <FieldGrid>
            <Field label="ชื่อ-นามสกุล" required span={2}>
              <Input
                id="displayName"
                value={formData.displayName}
                onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                placeholder="ชื่อ-นามสกุล"
                required
              />
            </Field>
            <Field label="เบอร์โทรศัพท์" required hint="กรอกเบอร์โทร 9-10 หลัก">
              <Input
                id="phone"
                inputMode="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="08x-xxx-xxxx"
                required
              />
            </Field>
            <Field label="เบอร์โทรฉุกเฉิน" hint="กรณีติดต่อเบอร์หลักไม่ได้">
              <Input
                id="emergencyPhone"
                inputMode="tel"
                value={formData.emergencyPhone}
                onChange={(e) => setFormData({ ...formData, emergencyPhone: e.target.value })}
                placeholder="08x-xxx-xxxx"
              />
            </Field>
            <Field label="อีเมล">
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="parent@example.com"
              />
            </Field>
            <Field label="สาขาที่สะดวก" hint="สาขาที่ผู้ปกครองมาใช้บริการบ่อย">
              <FormSelect
                value={formData.preferredBranchId || 'none'}
                onValueChange={(value) => setFormData({ ...formData, preferredBranchId: value === 'none' ? '' : value })}
                placeholder="เลือกสาขา"
                options={[
                  { value: 'none', label: 'ไม่ระบุ' },
                  ...branches.map((branch) => ({ value: branch.id, label: branch.name })),
                ]}
              />
            </Field>
          </FieldGrid>
        </FormSection>

        <FormSection
          title="ที่อยู่"
          icon={MapPin}
          description="ไม่บังคับ — ถ้ากรอก ต้องมีบ้านเลขที่ แขวง/ตำบล เขต/อำเภอ และจังหวัด"
        >
          <FieldGrid>
            <Field label="บ้านเลขที่">
              <Input
                id="houseNumber"
                value={formData.address.houseNumber}
                onChange={(e) => setAddress('houseNumber', e.target.value)}
                placeholder="123/45"
              />
            </Field>
            <Field label="ถนน">
              <Input
                id="street"
                value={formData.address.street}
                onChange={(e) => setAddress('street', e.target.value)}
                placeholder="ถนนสุขุมวิท"
              />
            </Field>
            <Field label="แขวง/ตำบล">
              <Input
                id="subDistrict"
                value={formData.address.subDistrict}
                onChange={(e) => setAddress('subDistrict', e.target.value)}
                placeholder="คลองเตย"
              />
            </Field>
            <Field label="เขต/อำเภอ">
              <Input
                id="district"
                value={formData.address.district}
                onChange={(e) => setAddress('district', e.target.value)}
                placeholder="คลองเตย"
              />
            </Field>
            <Field label="จังหวัด">
              <ProvinceCombobox
                value={formData.address.province}
                onChange={(value) => setAddress('province', value)}
                placeholder="เลือกจังหวัด..."
              />
            </Field>
            <Field label="รหัสไปรษณีย์">
              <Input
                id="postalCode"
                inputMode="numeric"
                value={formData.address.postalCode}
                onChange={(e) => setAddress('postalCode', e.target.value)}
                placeholder="10110"
                maxLength={5}
              />
            </Field>
          </FieldGrid>
        </FormSection>

        <FormSection title="ข้อมูล LINE" icon={MessageCircle} description="ปกติได้มาเองเมื่อผู้ปกครองลงทะเบียนผ่าน LINE">
          <FieldGrid>
            <Field label="LINE User ID">
              <Input
                id="lineUserId"
                value={formData.lineUserId}
                onChange={(e) => setFormData({ ...formData, lineUserId: e.target.value })}
                placeholder="U1234567890abcdef"
              />
            </Field>
            <Field label="รูปโปรไฟล์ URL">
              <Input
                id="pictureUrl"
                value={formData.pictureUrl}
                onChange={(e) => setFormData({ ...formData, pictureUrl: e.target.value })}
                placeholder="https://..."
              />
            </Field>
          </FieldGrid>
        </FormSection>
      </FormSheet>

      <FormActions className="hidden lg:flex">
        <Button type="button" variant="outline" asChild>
          <Link href="/parents">
            <X className="h-4 w-4 mr-2" />
            ยกเลิก
          </Link>
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              กำลังบันทึก...
            </>
          ) : (
            <>
              <Save className="h-4 w-4 mr-2" />
              {isEdit ? 'บันทึกการแก้ไข' : 'เพิ่มผู้ปกครอง'}
            </>
          )}
        </Button>
      </FormActions>
      </div>

      {/* Phone: same two actions, always in reach */}
      <div className="app-foot">
        <Button type="button" variant="outline" size="lg" className="px-4" asChild><Link href="/parents">ยกเลิก</Link></Button>
        <Button type="submit" size="lg" className="min-w-0 flex-1 px-4" disabled={loading}>
          {loading ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />}
          {loading ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : 'เพิ่มผู้ปกครอง'}
        </Button>
      </div>
    </form>
  );
}
