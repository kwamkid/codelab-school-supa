'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Student } from '@/types/models';
import { createStudent, updateStudent } from '@/lib/services/parents';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { FormSheet, FormSection, FieldGrid, Field, FormActions } from '@/components/ui/form-layout';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { FormSelect } from '@/components/ui/form-select';
import { GradeLevelCombobox } from "@/components/ui/grade-level-combobox";
import { SchoolNameCombobox } from "@/components/ui/school-name-combobox";
import { toast } from 'sonner';
import { Loader2, Save, X, AlertCircle, User, GraduationCap, HeartPulse, Phone, ToggleLeft } from 'lucide-react';
import Link from 'next/link';
import { StudentPhotoPicker } from '@/components/students/student-photo-picker';

interface StudentFormProps {
  parentId: string;
  student?: Student;
  isEdit?: boolean;
  /** Where to go after save/cancel. Falls back to the parent detail page. */
  returnTo?: string;
}

export default function StudentForm({ parentId, student, isEdit = false, returnTo }: StudentFormProps) {
  const router = useRouter();
  const backTo = returnTo || `/parents/${parentId}`;
  const [loading, setLoading] = useState(false);
  
  const [formData, setFormData] = useState({
    name: student?.name || '',
    nameEn: student?.nameEn || '',
    nickname: student?.nickname || '',
    birthdate: student?.birthdate ? new Date(student.birthdate).toISOString().split('T')[0] : '',
    gender: student?.gender || 'M' as 'M' | 'F',
    schoolName: student?.schoolName || '',
    gradeLevel: student?.gradeLevel || '',
    allergies: student?.allergies || '',
    specialNeeds: student?.specialNeeds || '',
    emergencyContact: student?.emergencyContact || '',
    emergencyPhone: student?.emergencyPhone || '',
    isActive: student?.isActive ?? true,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate
    if (!formData.name || !formData.birthdate || !formData.gender) {
      toast.error('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน');
      return;
    }

    // Validate age (must be between 4-18 years old)
    const birthDate = new Date(formData.birthdate);
    const today = new Date();
    const age = today.getFullYear() - birthDate.getFullYear();
    
    if (age < 4 || age > 18) {
      toast.error('นักเรียนต้องมีอายุระหว่าง 4-18 ปี');
      return;
    }

    // Validate emergency phone if provided
    if (formData.emergencyPhone) {
      const phoneRegex = /^[0-9]{9,10}$/;
      const cleanPhone = formData.emergencyPhone.replace(/-/g, '');
      if (!phoneRegex.test(cleanPhone)) {
        toast.error('เบอร์โทรฉุกเฉินไม่ถูกต้อง');
        return;
      }
    }

    setLoading(true);

    try {
      const studentData: Omit<Student, 'id' | 'parentId'> = {
        name: formData.name,
        nameEn: formData.nameEn.trim(),
        nickname: formData.nickname,
        birthdate: new Date(formData.birthdate),
        gender: formData.gender,
        isActive: formData.isActive,
        ...((isEdit || formData.schoolName) && { schoolName: formData.schoolName }),
        ...((isEdit || formData.gradeLevel) && { gradeLevel: formData.gradeLevel }),
        ...((isEdit || formData.allergies) && { allergies: formData.allergies }),
        ...((isEdit || formData.specialNeeds) && { specialNeeds: formData.specialNeeds }),
        ...((isEdit || formData.emergencyContact) && { emergencyContact: formData.emergencyContact }),
        ...((isEdit || formData.emergencyPhone) && { emergencyPhone: formData.emergencyPhone.replace(/-/g, '') }),
      };

      if (isEdit && student?.id) {
        await updateStudent(parentId, student.id, studentData);
        toast.success('อัปเดตข้อมูลนักเรียนเรียบร้อยแล้ว');
      } else {
        await createStudent(parentId, studentData);
        toast.success('เพิ่มนักเรียนใหม่เรียบร้อยแล้ว');
      }
      
      router.push(backTo);
    } catch (error) {
      console.error('Error saving student:', error);
      toast.error(isEdit ? 'ไม่สามารถอัปเดตข้อมูลได้' : 'ไม่สามารถเพิ่มนักเรียนได้');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="lg:mx-auto lg:max-w-3xl">
      <div className="space-y-4">
      <FormSheet className="app-panel">
        <FormSection title="ข้อมูลนักเรียน" icon={User}>
          <FieldGrid>
            <Field label="ชื่อ-นามสกุล" required>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="ชื่อ-นามสกุล"
                required
              />
            </Field>
            <Field label="ชื่อเล่น">
              <Input
                id="nickname"
                value={formData.nickname}
                onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
                placeholder="ชื่อเล่น"
              />
            </Field>
            <Field
              label="ชื่อ-นามสกุล (ภาษาอังกฤษ)"
              hint="ใช้สำหรับออกใบประกาศนียบัตร (ถ้าไม่กรอก จะใช้ชื่อภาษาไทยแทน)"
              span={2}
            >
              <Input
                id="nameEn"
                value={formData.nameEn}
                onChange={(e) => setFormData({ ...formData, nameEn: e.target.value })}
                placeholder="เช่น Somchai Jaidee"
              />
            </Field>
            <Field label="วันเกิด" required hint="นักเรียนต้องมีอายุ 4-18 ปี">
              <DateRangePicker
                mode="single"
                value={formData.birthdate}
                onChange={(date) => setFormData({ ...formData, birthdate: date || '' })}
                placeholder="เลือกวันที่"
              />
            </Field>
            <Field label="เพศ" required>
              <FormSelect
                value={formData.gender}
                onValueChange={(value) => setFormData({ ...formData, gender: value as 'M' | 'F' })}
                options={[
                  { value: 'M', label: 'ชาย' },
                  { value: 'F', label: 'หญิง' },
                ]}
              />
            </Field>
            <Field label="รูปนักเรียน" span={2}>
              {isEdit && student?.id ? (
                // saves on its own (private bucket) — not part of this form's submit
                <StudentPhotoPicker studentId={student.id} photo={student.profileImage} name={student.name} />
              ) : (
                <p className="text-base text-gray-500">บันทึกก่อนแล้วค่อยเพิ่มรูป</p>
              )}
            </Field>
          </FieldGrid>
        </FormSection>

        <FormSection title="การศึกษา" icon={GraduationCap}>
          <FieldGrid>
            <Field label="โรงเรียน" hint="เลือกจากรายชื่อที่มี หรือพิมพ์ชื่อใหม่">
              <SchoolNameCombobox
                value={formData.schoolName}
                onChange={(value) => setFormData({ ...formData, schoolName: value })}
                placeholder="พิมพ์ชื่อโรงเรียน..."
              />
            </Field>
            <Field label="ระดับชั้น" hint='เริ่มพิมพ์เพื่อค้นหา เช่น "ป", "ประถม", "Grade", "Year"'>
              <GradeLevelCombobox
                value={formData.gradeLevel}
                onChange={(value) => setFormData({ ...formData, gradeLevel: value })}
                placeholder="พิมพ์ระดับชั้น เช่น ป.4, Grade 3..."
              />
            </Field>
          </FieldGrid>
        </FormSection>

        <FormSection title="สุขภาพและความต้องการพิเศษ" icon={HeartPulse}>
          <FieldGrid>
            <Field
              label={
                <span className="inline-flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-red-500" />
                  ข้อมูลการแพ้อาหาร/ยา
                </span>
              }
            >
              <Textarea
                id="allergies"
                value={formData.allergies}
                onChange={(e) => setFormData({ ...formData, allergies: e.target.value })}
                placeholder="ระบุอาหารหรือยาที่แพ้ (ถ้ามี)"
                rows={2}
              />
            </Field>
            <Field label="ความต้องการพิเศษ">
              <Textarea
                id="specialNeeds"
                value={formData.specialNeeds}
                onChange={(e) => setFormData({ ...formData, specialNeeds: e.target.value })}
                placeholder="ระบุความต้องการพิเศษ (ถ้ามี)"
                rows={2}
              />
            </Field>
          </FieldGrid>
        </FormSection>

        <FormSection title="ผู้ติดต่อฉุกเฉิน" icon={Phone}>
          <FieldGrid>
            <Field label="ชื่อผู้ติดต่อฉุกเฉิน">
              <Input
                id="emergencyContact"
                value={formData.emergencyContact}
                onChange={(e) => setFormData({ ...formData, emergencyContact: e.target.value })}
                placeholder="ชื่อ-นามสกุล"
              />
            </Field>
            <Field label="เบอร์โทรฉุกเฉิน">
              <Input
                id="emergencyPhone"
                inputMode="tel"
                value={formData.emergencyPhone}
                onChange={(e) => setFormData({ ...formData, emergencyPhone: e.target.value })}
                placeholder="08x-xxx-xxxx"
              />
            </Field>
          </FieldGrid>
        </FormSection>

        {isEdit && (
          <FormSection title="สถานะ" icon={ToggleLeft}>
            <div className="flex items-center gap-2">
              <Checkbox
                id="isActive"
                checked={formData.isActive}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, isActive: checked as boolean })
                }
              />
              <Label htmlFor="isActive" className="text-base font-normal">
                ใช้งาน
              </Label>
            </div>
          </FormSection>
        )}
      </FormSheet>

      <FormActions className="hidden lg:flex">
        <Button type="button" variant="outline" asChild>
          <Link href={backTo}>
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
              {isEdit ? 'บันทึกการแก้ไข' : 'เพิ่มนักเรียน'}
            </>
          )}
        </Button>
      </FormActions>
      </div>

      {/* Phone: same two actions, always in reach */}
      <div className="app-foot">
        <Button type="button" variant="outline" size="lg" className="px-4" asChild><Link href={backTo}>ยกเลิก</Link></Button>
        <Button type="submit" size="lg" className="min-w-0 flex-1 px-4" disabled={loading}>
          {loading ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />}
          {loading ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : 'เพิ่มนักเรียน'}
        </Button>
      </div>
    </form>
  );
}
