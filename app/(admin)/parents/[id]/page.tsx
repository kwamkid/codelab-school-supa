'use client';

import { allergyText } from '@/lib/allergy';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Parent, Student, Branch } from '@/types/models';
import { getParentWithStudents, updateParent, checkParentPhoneExists } from '@/lib/services/parents';
import { getBranch, getActiveBranches } from '@/lib/services/branches';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { DetailPanel, DetailSection, DetailRows, DetailRow } from '@/components/ui/detail-panel';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { BranchBadge } from '@/components/ui/branch-badge';
import { Pill } from '@/components/ui/pill';
import { Tooltip } from '@/components/ui/tooltip';
import { FormSelect } from '@/components/ui/form-select';
import { LineRecipientsCard } from '@/components/parents/line-recipients-card';
import { AdSourceCard } from '@/components/shared/ad-source';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { 
  Edit, 
  Users,
  Plus,
  User,
  Home,
  CheckCircle,
  AlertCircle,
  Link as LinkIcon,
  Unlink,
  Loader2,
  QrCode,
  Phone,
  Save,
  X
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { SectionLoading } from '@/components/ui/loading';
import { formatDate } from '@/lib/utils';
import { QRCodeSVG } from 'qrcode.react';
import { authFetch } from '@/lib/auth-fetch';

export default function ParentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const parentId = params.id as string;
  
  const [parent, setParent] = useState<Parent | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [preferredBranch, setPreferredBranch] = useState<Branch | null>(null);
  const [loading, setLoading] = useState(true);

  // This page is edit-only now; read-only viewing happens in the list's modal.
  const [isEditing, setIsEditing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const emptyForm = {
    displayName: '', phone: '', emergencyPhone: '', email: '',
    lineUserId: '', pictureUrl: '', preferredBranchId: '',
    address: { houseNumber: '', street: '', subDistrict: '', district: '', province: '', postalCode: '' },
  };
  const [formData, setFormData] = useState(emptyForm);

  // Populate the edit form from a parent record
  const fillForm = (p: Parent) => setFormData({
    displayName: p.displayName || '',
    phone: p.phone || '',
    emergencyPhone: p.emergencyPhone || '',
    email: p.email || '',
    lineUserId: p.lineUserId || '',
    pictureUrl: p.pictureUrl || '',
    preferredBranchId: p.preferredBranchId || '',
    address: {
      houseNumber: p.address?.houseNumber || '',
      street: p.address?.street || '',
      subDistrict: p.address?.subDistrict || '',
      district: p.address?.district || '',
      province: p.address?.province || '',
      postalCode: p.address?.postalCode || '',
    },
  });
  
  // QR Dialog states
  const [showQRDialog, setShowQRDialog] = useState(false);
  const [generatingQR, setGeneratingQR] = useState(false);
  const [qrLink, setQrLink] = useState('');
  
  // Unlink dialog states
  const [showUnlinkDialog, setShowUnlinkDialog] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  useEffect(() => {
    if (parentId) {
      loadParentDetails();
    }
  }, [parentId]);

  // Load branches for the preferred-branch dropdown (edit mode)
  useEffect(() => {
    getActiveBranches().then(setBranches).catch(() => setBranches([]));
  }, []);

  const loadParentDetails = async () => {
    try {
      const { parent: parentData, students: studentsData } = await getParentWithStudents(parentId);
      
      if (!parentData) {
        toast.error('ไม่พบข้อมูลผู้ปกครอง');
        router.push('/parents');
        return;
      }
      
      setParent(parentData);
      setStudents(studentsData);
      fillForm(parentData);

      // Load preferred branch if exists
      if (parentData.preferredBranchId) {
        const branch = await getBranch(parentData.preferredBranchId);
        setPreferredBranch(branch);
      }
    } catch (error) {
      console.error('Error loading parent details:', error);
      toast.error('ไม่สามารถโหลดข้อมูลได้');
    } finally {
      setLoading(false);
    }
  };

  const cancelEdit = () => {
    router.push('/parents');
  };

  // Save inline-edited parent info. Validation mirrors components/parents/parent-form.tsx.
  const handleSave = async () => {
    if (!parent) return;

    if (!formData.displayName || !formData.phone) {
      toast.error('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน');
      return;
    }
    const phoneRegex = /^[0-9]{9,10}$/;
    const cleanPhone = formData.phone.replace(/-/g, '');
    if (!phoneRegex.test(cleanPhone)) {
      toast.error('เบอร์โทรศัพท์ไม่ถูกต้อง');
      return;
    }
    if (formData.emergencyPhone) {
      const cleanEmergency = formData.emergencyPhone.replace(/-/g, '');
      if (!phoneRegex.test(cleanEmergency)) {
        toast.error('เบอร์โทรฉุกเฉินไม่ถูกต้อง');
        return;
      }
    }
    if (formData.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email)) {
        toast.error('อีเมลไม่ถูกต้อง');
        return;
      }
    }
    const hasAddressData = Object.values(formData.address).some((v) => v.trim() !== '');
    if (hasAddressData) {
      if (!formData.address.houseNumber || !formData.address.subDistrict ||
          !formData.address.district || !formData.address.province) {
        toast.error('กรุณากรอกข้อมูลที่อยู่ให้ครบถ้วน (บ้านเลขที่, แขวง/ตำบล, เขต/อำเภอ, จังหวัด)');
        return;
      }
    }

    setSaving(true);
    try {
      const phoneExists = await checkParentPhoneExists(cleanPhone, parent.id);
      if (phoneExists) {
        toast.error('เบอร์โทรศัพท์นี้มีอยู่ในระบบแล้ว');
        setSaving(false);
        return;
      }

      await updateParent(parent.id, {
        displayName: formData.displayName,
        phone: cleanPhone,
        emergencyPhone: formData.emergencyPhone ? formData.emergencyPhone.replace(/-/g, '') : undefined,
        email: formData.email || undefined,
        preferredBranchId: formData.preferredBranchId || undefined,
        lineUserId: formData.lineUserId || undefined,
        pictureUrl: formData.pictureUrl || undefined,
        address: hasAddressData ? formData.address : undefined,
      });

      toast.success('อัปเดตข้อมูลผู้ปกครองเรียบร้อยแล้ว');
      router.push('/parents');
    } catch (error) {
      console.error('Error updating parent:', error);
      toast.error('ไม่สามารถอัปเดตข้อมูลได้');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateQR = async () => {
    if (!parent) return;
    
    setGeneratingQR(true);
    try {
      const res = await authFetch('/api/admin/link-tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parentId: parent.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'ไม่สามารถสร้าง QR Code ได้');
      }
      const token = data.token;

      // Get LIFF ID from environment or settings
      const liffId = process.env.NEXT_PUBLIC_LIFF_ID || '2007575627-GmKBZJdo';
      
      // Create LIFF URL with token
      const link = `https://liff.line.me/${liffId}/link-account?token=${token}`;
      
      console.log('Generated QR link:', link);
      
      setQrLink(link);
      setShowQRDialog(true);
    } catch (error: any) {
      console.error('Error generating QR:', error);
      if (error.message === 'Parent already linked to LINE') {
        toast.error('ผู้ปกครองเชื่อมต่อ LINE แล้ว');
      } else {
        toast.error('ไม่สามารถสร้าง QR Code ได้');
      }
    } finally {
      setGeneratingQR(false);
    }
  };

  const handleUnlink = async () => {
    if (!parent) return;
    
    setUnlinking(true);
    try {
      // Clear LINE data by passing null (will use deleteField in service)
      await updateParent(parent.id, {
        lineUserId: null,
        lineDisplayName: null,
        pictureUrl: null
      });
      
      toast.success('ยกเลิกการเชื่อมต่อ LINE เรียบร้อยแล้ว');
      setShowUnlinkDialog(false);
      
      // Reload data
      await loadParentDetails();
    } catch (error) {
      console.error('Error unlinking:', error);
      toast.error('ไม่สามารถยกเลิกการเชื่อมต่อได้');
    } finally {
      setUnlinking(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('คัดลอกลิงก์แล้ว');
    } catch (err) {
      toast.error('ไม่สามารถคัดลอกได้');
    }
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!parent) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลผู้ปกครอง</p>
        <Link href="/parents" className="text-red-500 hover:text-red-600 mt-4 inline-block">
          กลับไปหน้ารายการผู้ปกครอง
        </Link>
      </div>
    );
  }

  const activeStudents = students.filter(s => s.isActive);
  const setAddress = (key: keyof typeof formData.address, value: string) =>
    setFormData({ ...formData, address: { ...formData.address, [key]: value } });
  const addressFields: { key: keyof typeof formData.address; label: string; placeholder: string; maxLength?: number }[] = [
    { key: 'houseNumber', label: 'บ้านเลขที่', placeholder: '123/45' },
    { key: 'street', label: 'ถนน', placeholder: 'ถนนสุขุมวิท' },
    { key: 'subDistrict', label: 'แขวง/ตำบล', placeholder: 'คลองเตย' },
    { key: 'district', label: 'เขต/อำเภอ', placeholder: 'คลองเตย' },
    { key: 'province', label: 'จังหวัด', placeholder: 'กรุงเทพมหานคร' },
    { key: 'postalCode', label: 'รหัสไปรษณีย์', placeholder: '10110', maxLength: 5 },
  ];

  return (
    <div className="app-page max-w-7xl mx-auto">
      <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title={parent.displayName || 'ผู้ปกครอง'}
        backHref="/parents"
        className="mb-0"
        description={
          <div className="flex flex-wrap items-center gap-2">
            {parent.phone && <a href={`tel:${parent.phone}`} className="num text-blue-600 hover:underline">{parent.phone}</a>}
            {parent.lineUserId
              ? <Pill tone="green">เชื่อมต่อ LINE แล้ว</Pill>
              : <Pill tone="amber">ยังไม่เชื่อมต่อ LINE</Pill>}
            {parent.preferredBranchId && (
              <BranchBadge branchId={parent.preferredBranchId} name={preferredBranch?.name} size="sm" />
            )}
          </div>
        }
        action={
          <>
            {parent.phone && (
              <a href={`tel:${parent.phone}`} className="tone-btn m-pressable gap-2 lg:hidden" data-tone="green">
                <Phone className="size-5" />
                โทรหาผู้ปกครอง
              </a>
            )}
            <Button variant="outline" className="max-lg:hidden" onClick={cancelEdit} disabled={saving}>
              <X className="h-4 w-4" />
              ยกเลิก
            </Button>
            <Button className="max-lg:hidden" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              บันทึก
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6 items-start">
        {/* Main sheet: contact → address → children */}
        <DetailPanel className="app-panel lg:col-span-2">
          <DetailSection title="ข้อมูลติดต่อ" icon={User}>
            <ParentInfo
              name={parent.displayName}
              phone={parent.phone}
              imageUrl={parent.pictureUrl}
              lineLinked={!!parent.lineUserId}
              show={['phone', 'line']}
              size="lg"
              className="max-lg:hidden"
            />
            {isEditing ? (
              <div className="space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="displayName">ชื่อ-นามสกุล *</Label>
                  <Input id="displayName" value={formData.displayName}
                    onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                    placeholder="ชื่อ-นามสกุล" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label htmlFor="phone">เบอร์โทรหลัก *</Label>
                    <Input id="phone" inputMode="tel" value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="08x-xxx-xxxx" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="emergencyPhone">เบอร์โทรฉุกเฉิน</Label>
                    <Input id="emergencyPhone" inputMode="tel" value={formData.emergencyPhone}
                      onChange={(e) => setFormData({ ...formData, emergencyPhone: e.target.value })}
                      placeholder="08x-xxx-xxxx" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label htmlFor="email">อีเมล</Label>
                    <Input id="email" type="email" value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="parent@example.com" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="preferredBranchId">สาขาหลัก</Label>
                    <FormSelect
                      value={formData.preferredBranchId || 'none'}
                      onValueChange={(v) => setFormData({ ...formData, preferredBranchId: v === 'none' ? '' : v })}
                      placeholder="เลือกสาขา"
                      options={[
                        { value: 'none', label: 'ไม่ระบุ' },
                        ...branches.map((b) => ({ value: b.id, label: b.name })),
                      ]}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                {parent.emergencyPhone && (
                  <div>
                    <dt className="text-sm text-gray-500">เบอร์โทรฉุกเฉิน</dt>
                    <dd className="num">{parent.emergencyPhone}</dd>
                  </div>
                )}
                {parent.email && (
                  <div>
                    <dt className="text-sm text-gray-500">อีเมล</dt>
                    <dd className="break-all">{parent.email}</dd>
                  </div>
                )}
                {preferredBranch && (
                  <div>
                    <dt className="text-sm text-gray-500">สาขาหลัก</dt>
                    <dd><BranchBadge branchId={preferredBranch.id} name={preferredBranch.name} size="sm" /></dd>
                  </div>
                )}
                {parent.lastLoginAt && (
                  <div>
                    <dt className="text-sm text-gray-500">เข้าใช้งานล่าสุด</dt>
                    <dd>{formatDate(parent.lastLoginAt, 'long')}</dd>
                  </div>
                )}
              </dl>
            )}
          </DetailSection>

          {(isEditing || parent.address) && (
            <DetailSection title="ที่อยู่" icon={Home}>
              {isEditing ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {addressFields.map((f) => (
                    <div key={f.key} className="space-y-1">
                      <Label>{f.label}</Label>
                      <Input value={formData.address[f.key]} placeholder={f.placeholder} maxLength={f.maxLength}
                        onChange={(e) => setAddress(f.key, e.target.value)} />
                    </div>
                  ))}
                </div>
              ) : parent.address && (
                <p>
                  {parent.address.houseNumber}
                  {parent.address.street && ` ถ.${parent.address.street}`}
                  {' '}แขวง/ตำบล {parent.address.subDistrict} เขต/อำเภอ {parent.address.district}
                  {' '}จังหวัด {parent.address.province} {parent.address.postalCode}
                </p>
              )}
            </DetailSection>
          )}

          <DetailSection
            title={`นักเรียน (${activeStudents.length})`}
            icon={Users}
            action={students.length > 0 && (
              <Button asChild variant="outline">
                <Link href={`/parents/${parentId}/students/new`}>
                  <Plus className="h-4 w-4" />
                  เพิ่มนักเรียน
                </Link>
              </Button>
            )}
          >
            {students.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-gray-500">ยังไม่มีข้อมูลนักเรียน</p>
                <Button asChild>
                  <Link href={`/parents/${parentId}/students/new`}>
                    <Plus className="h-4 w-4" />
                    เพิ่มนักเรียนคนแรก
                  </Link>
                </Button>
              </div>
            ) : (
              <DetailRows>
                {students.map((student) => (
                  <DetailRow
                    key={student.id}
                    dotClassName={student.isActive ? 'bg-emerald-500' : 'bg-gray-300'}
                    muted={!student.isActive}
                    right={
                      <Tooltip label="แก้ไขข้อมูลนักเรียน">
                        <Button asChild variant="ghost" size="icon">
                          <Link href={`/parents/${parentId}/students/${student.id}/edit`} aria-label="แก้ไขข้อมูลนักเรียน">
                            <Edit className="h-4 w-4" />
                          </Link>
                        </Button>
                      </Tooltip>
                    }
                  >
                    <StudentInfo
                      student={{
                        name: student.name,
                        nickname: student.nickname,
                        birthdate: student.birthdate,
                        schoolName: student.schoolName,
                        gradeLevel: student.gradeLevel,
                      }}
                      show={['nickname', 'age', 'school', 'grade']}
                      size="lg"
                    />
                    <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                      <span>เกิด {formatDate(student.birthdate)}</span>
                      <Pill tone={student.gender === 'M' ? 'blue' : 'violet'} size="sm">
                        {student.gender === 'M' ? 'ชาย' : 'หญิง'}
                      </Pill>
                      {!student.isActive && <Pill tone="gray" size="sm">ไม่ใช้งาน</Pill>}
                      {allergyText(student.allergies) && <Pill tone="red" size="sm">แพ้: {allergyText(student.allergies)}</Pill>}
                      {student.specialNeeds && <Pill tone="amber" size="sm">ความต้องการพิเศษ: {student.specialNeeds}</Pill>}
                    </div>
                    {(student.emergencyContact || student.emergencyPhone) && (
                      <p className="text-sm text-gray-600">
                        ติดต่อฉุกเฉิน: {student.emergencyContact}
                        {student.emergencyPhone && ` - ${student.emergencyPhone}`}
                      </p>
                    )}
                  </DetailRow>
                ))}
              </DetailRows>
            )}
          </DetailSection>
        </DetailPanel>

        {/* Side: LINE link + extra recipients, then ad source */}
        <div className="min-w-0 space-y-4 lg:space-y-6">
          <DetailPanel className="app-panel">
            <DetailSection title="การเชื่อมต่อ LINE" icon={LinkIcon}>
              {parent.lineUserId ? (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-green-700">
                    <CheckCircle className="h-4 w-4 shrink-0" />
                    เชื่อมต่อสำเร็จ — รับการแจ้งเตือนผ่าน LINE ได้
                  </p>
                  <div>
                    <ParentInfo
                      name={parent.lineDisplayName || parent.displayName}
                      imageUrl={parent.pictureUrl}
                      show={[]}
                    />
                    <p className="text-sm text-gray-500 mt-1">LINE Display Name</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">LINE User ID</p>
                    <p className="font-mono text-sm break-all">{parent.lineUserId}</p>
                  </div>
                  <Button
                    variant="outline"
                    className="w-full text-red-600 hover:text-red-700 hover:bg-red-50"
                    onClick={() => setShowUnlinkDialog(true)}
                  >
                    <Unlink className="h-4 w-4" />
                    ยกเลิกการเชื่อมต่อ
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-orange-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    ยังไม่ได้เชื่อมต่อ LINE
                  </p>
                  <p className="text-gray-600">เชื่อมต่อ LINE เพื่อรับการแจ้งเตือนและใช้งานระบบผ่าน LINE</p>
                  <Button
                    className="w-full bg-green-600 hover:bg-green-700"
                    onClick={handleGenerateQR}
                    disabled={generatingQR}
                  >
                    {generatingQR ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        กำลังสร้าง...
                      </>
                    ) : (
                      <>
                        <QrCode className="h-4 w-4" />
                        สร้าง QR Code เชื่อมต่อ
                      </>
                    )}
                  </Button>
                </div>
              )}
            </DetailSection>

            {/* ผู้รับแจ้งเตือน LINE เพิ่มเติม (พ่อ/แม่คนที่ 2) */}
            <LineRecipientsCard parentId={parentId} />
          </DetailPanel>

          {/* มาจากโฆษณาไหน (ซ่อนเองถ้าไม่มี) */}
          <AdSourceCard parentId={parentId} />
        </div>
      </div>
      </div>

      {/* Phone: save and cancel, always in reach */}
      <div className="app-foot">
        <Button variant="outline" size="lg" className="px-4" onClick={cancelEdit} disabled={saving}>ยกเลิก</Button>
        <Button size="lg" className="min-w-0 flex-1 px-4" onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />}
          บันทึก
        </Button>
      </div>

      {/* QR Code Dialog */}
      <Dialog open={showQRDialog} onOpenChange={setShowQRDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>QR Code สำหรับเชื่อมต่อ LINE</DialogTitle>
            <DialogDescription>
              ให้ผู้ปกครองสแกน QR Code นี้ผ่าน LINE
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-lg border flex justify-center">
              <QRCodeSVG value={qrLink} size={200} level="M" />
            </div>
            
            <div className="space-y-2">
              <p className="text-sm text-gray-600 text-center">
                หรือคัดลอกลิงก์ด้านล่าง
              </p>
              <div className="flex gap-2">
                <Input value={qrLink} readOnly />
                <Button 
                  variant="outline" 
                  onClick={() => copyToClipboard(qrLink)}
                >
                  คัดลอก
                </Button>
              </div>
            </div>
            
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-sm">
                <strong>ขั้นตอนการใช้งาน:</strong>
                <ol className="list-decimal list-inside mt-2 space-y-1">
                  <li>ให้ผู้ปกครองสแกน QR Code ผ่าน LINE</li>
                  <li>กรอกเบอร์โทร {parent.phone}</li>
                  <li>ยืนยันการเชื่อมต่อ</li>
                </ol>
              </AlertDescription>
            </Alert>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowQRDialog(false)}>
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unlink Confirmation Dialog */}
      <Dialog open={showUnlinkDialog} onOpenChange={setShowUnlinkDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ยืนยันการยกเลิกการเชื่อมต่อ</DialogTitle>
            <DialogDescription>
              คุณต้องการยกเลิกการเชื่อมต่อ LINE ของ {parent.displayName} หรือไม่?
            </DialogDescription>
          </DialogHeader>
          
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              หลังจากยกเลิกการเชื่อมต่อ ผู้ปกครองจะไม่ได้รับการแจ้งเตือนผ่าน LINE
            </AlertDescription>
          </Alert>
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowUnlinkDialog(false)}
              disabled={unlinking}
            >
              ไม่ยกเลิก
            </Button>
            <Button 
              variant="destructive"
              onClick={handleUnlink}
              disabled={unlinking}
            >
              {unlinking ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  กำลังดำเนินการ...
                </>
              ) : (
                'ยืนยันยกเลิก'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}