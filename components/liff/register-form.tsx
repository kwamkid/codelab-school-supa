'use client';

// components/liff/register-form.tsx — moved out of app/liff/register/page.tsx (2026-12-10) so the admin
// test page renders the same form.

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { SchoolNameCombobox } from '@/components/ui/school-name-combobox';
import { GradeLevelCombobox } from '@/components/ui/grade-level-combobox';
import { said, tr } from '@/lib/i18n/parent'
import { toast } from 'sonner';
import { Loader2, CheckCircle, User, GraduationCap } from 'lucide-react';

export interface RegisterPayload {
  parentName: string;
  parentPhone: string;
  student: {
    name: string;
    nickname: string;
    birthdate: string;
    gender: 'M' | 'F';
    schoolName: string | null;
    gradeLevel: string | null;
  };
}

export interface RegisterPrefill {
  parentName?: string;
  parentPhone?: string;
  studentName?: string;
  studentNickname?: string;
  studentBirthdate?: string;
  studentGender?: 'M' | 'F';
  studentSchoolName?: string;
  studentGradeLevel?: string;
}

/**
 * The parent signup form — shared by the LIFF page (app/liff/register) and the admin
 * "ทดลองกรอกฟอร์ม" page (app/form-test/register, pattern lib/server/form-test.ts).
 * The host decides where data goes: `loadParent` (already-registered family, or null) + `submit`.
 */
export function RegisterForm({
  ready,
  loadParent,
  submit,
  prefill,
  onDone,
  doneLabel = tr('ไปหน้าโปรไฟล์'),
}: {
  /** false while the host is still resolving who is filling the form */
  ready: boolean;
  loadParent?: () => Promise<{ id: string; displayName?: string; phone?: string } | null>;
  submit: (payload: RegisterPayload) => Promise<unknown>;
  prefill?: RegisterPrefill;
  /** success-screen button; default = open the LIFF profile page */
  onDone?: () => void;
  doneLabel?: string;
}) {
  const router = useRouter();
  const submitGuardRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // Existing parent (found by LINE ID)
  const [existingParentId, setExistingParentId] = useState<string | null>(null);

  // Parent fields
  const [parentName, setParentName] = useState(prefill?.parentName || '');
  const [parentPhone, setParentPhone] = useState(prefill?.parentPhone || '');

  // Student fields
  const [studentName, setStudentName] = useState(prefill?.studentName || '');
  const [studentNickname, setStudentNickname] = useState(prefill?.studentNickname || '');
  const [studentBirthdate, setStudentBirthdate] = useState(prefill?.studentBirthdate || '');
  const [studentGender, setStudentGender] = useState<'M' | 'F'>(prefill?.studentGender || 'M');
  const [studentSchoolName, setStudentSchoolName] = useState(prefill?.studentSchoolName || '');
  const [studentGradeLevel, setStudentGradeLevel] = useState(prefill?.studentGradeLevel || '');

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Already-registered family → pre-fill info (host decides how to look it up)
  useEffect(() => {
    if (!ready) return;
    if (!loadParent) {
      setLoading(false);
      return;
    }
    loadParent()
      .then((parent) => {
        if (parent) {
          setExistingParentId(parent.id);
          setParentName(parent.displayName || '');
          setParentPhone(parent.phone || '');
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const clearError = (key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const errCls = (key: string) => (errors[key] ? 'border-red-500 ring-1 ring-red-500' : '');

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!existingParentId) {
      if (!parentName.trim()) newErrors.parentName = tr('กรุณากรอกชื่อผู้ปกครอง');
      if (!parentPhone.trim()) newErrors.parentPhone = tr('กรุณากรอกเบอร์โทรศัพท์');
    }
    if (!studentName.trim()) newErrors.studentName = tr('กรุณากรอกชื่อนักเรียน');
    if (!studentNickname.trim()) newErrors.studentNickname = tr('กรุณากรอกชื่อเล่น');
    if (!studentBirthdate) newErrors.studentBirthdate = tr('กรุณาเลือกวันเกิด');

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      const firstErr = Object.values(newErrors)[0];
      if (firstErr) toast.error(firstErr);
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (submitGuardRef.current) return;
    if (!validate()) return;

    submitGuardRef.current = true;
    setSubmitting(true);

    try {
      // Parent + student are created server-side via the LINE-verified route.
      // LIFF parents can't use /api/admin/mutation (staff-only), so this goes
      // through /api/liff/register (service role, scoped to the verified LINE id).
      await submit({
        parentName: parentName.trim(),
        parentPhone: parentPhone.replace(/[-\s]/g, ''),
        student: {
          name: studentName.trim(),
          nickname: studentNickname.trim(),
          birthdate: new Date(studentBirthdate).toISOString(),
          gender: studentGender,
          schoolName: studentSchoolName.trim() || null,
          gradeLevel: studentGradeLevel.trim() || null,
        },
      });

      setShowSuccess(true);
    } catch (error: any) {
      console.error('Registration error:', error);
      // The server returns a friendly message (duplicate phone, missing data, …).
      toast.error(said(error?.message) || tr('เกิดข้อผิดพลาดในการลงทะเบียน'));
    } finally {
      submitGuardRef.current = false;
      setSubmitting(false);
    }
  };

  // Success screen
  if (showSuccess) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 text-center">
        <CheckCircle className="h-16 w-16 text-green-500 mb-4" />
        <h2 className="text-xl font-bold mb-2">{tr('ลงทะเบียนสำเร็จ!')}</h2>
        <p className="text-gray-600 mb-6">{tr('ทางสถาบันจะติดต่อกลับเพื่อยืนยันรายละเอียดและจัดคลาสเรียนให้')}</p>
        <Button
          onClick={() => (onDone ? onDone() : router.push('/liff/profile'))}
          className="bg-green-500 hover:bg-green-600"
        >
          {doneLabel}
        </Button>
      </div>
    );
  }

  if (loading || !ready) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-md mx-auto p-4 space-y-4">
        <h1 className="text-xl font-bold text-gray-900">{tr('ลงทะเบียนนักเรียน')}</h1>
        <p className="text-base text-gray-500">{tr('กรอกข้อมูลเพื่อลงทะเบียน ทางสถาบันจะจัดคลาสเรียนให้ภายหลัง')}</p>

        {/* Parent Section */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-4 w-4" />
              {tr('ผู้ปกครอง')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {existingParentId ? (
              <div className="flex items-center gap-3 p-3 bg-green-50 rounded-lg border border-green-200">
                <User className="h-5 w-5 text-green-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-base">{parentName}</p>
                  <p className="text-sm text-gray-500">{parentPhone}</p>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label className="text-base">{tr('ชื่อ-นามสกุล')}{' '}<span className="text-red-500">*</span></Label>
                  <Input
                    value={parentName}
                    onChange={(e) => { setParentName(e.target.value); clearError('parentName'); }}
                    placeholder={tr('ชื่อ-นามสกุลผู้ปกครอง')}
                    className={errCls('parentName')}
                  />
                  {errors.parentName && <p className="text-sm text-red-500">{errors.parentName}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label className="text-base">{tr('เบอร์โทรศัพท์')}{' '}<span className="text-red-500">*</span></Label>
                  <Input
                    value={parentPhone}
                    onChange={(e) => { setParentPhone(e.target.value); clearError('parentPhone'); }}
                    placeholder="08x-xxx-xxxx"
                    type="tel"
                    className={errCls('parentPhone')}
                  />
                  {errors.parentPhone && <p className="text-sm text-red-500">{errors.parentPhone}</p>}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Student Section */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <GraduationCap className="h-4 w-4" />
              {tr('นักเรียน')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-base">{tr('ชื่อ-นามสกุล')}{' '}<span className="text-red-500">*</span></Label>
              <Input
                value={studentName}
                onChange={(e) => { setStudentName(e.target.value); clearError('studentName'); }}
                placeholder={tr('ชื่อ-นามสกุลนักเรียน')}
                className={errCls('studentName')}
              />
              {errors.studentName && <p className="text-sm text-red-500">{errors.studentName}</p>}
            </div>
            <div className="space-y-1.5">
              <Label className="text-base">{tr('ชื่อเล่น')}{' '}<span className="text-red-500">*</span></Label>
              <Input
                value={studentNickname}
                onChange={(e) => { setStudentNickname(e.target.value); clearError('studentNickname'); }}
                placeholder={tr('ชื่อเล่น')}
                className={errCls('studentNickname')}
              />
              {errors.studentNickname && <p className="text-sm text-red-500">{errors.studentNickname}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-base">{tr('วันเกิด')}{' '}<span className="text-red-500">*</span></Label>
                <DateRangePicker
                  mode="single"
                  value={studentBirthdate}
                  onChange={(d) => { setStudentBirthdate(d || ''); clearError('studentBirthdate'); }}
                  maxDate={new Date()}
                  placeholder={tr('เลือกวันที่')}
                />
                {errors.studentBirthdate && <p className="text-sm text-red-500">{errors.studentBirthdate}</p>}
              </div>
              <div className="space-y-1.5">
                <Label className="text-base">{tr('เพศ')}{' '}<span className="text-red-500">*</span></Label>
                <FormSelect
                  value={studentGender}
                  onValueChange={(v) => setStudentGender(v as 'M' | 'F')}
                  options={[{ value: 'M', label: tr('ชาย') }, { value: 'F', label: tr('หญิง') }]}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-base">{tr('โรงเรียน')}</Label>
              <SchoolNameCombobox
                value={studentSchoolName}
                onChange={setStudentSchoolName}
                placeholder={tr('พิมพ์ชื่อโรงเรียน (ไม่บังคับ)')}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-base">{tr('ระดับชั้น')}</Label>
              <GradeLevelCombobox
                value={studentGradeLevel}
                onChange={setStudentGradeLevel}
                placeholder={tr('เลือกหรือพิมพ์ระดับชั้น...')}
              />
            </div>
          </CardContent>
        </Card>

        {/* Submit */}
        <Button
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full bg-green-500 hover:bg-green-600"
          size="lg"
        >
          {submitting ? (
            <><Loader2 className="h-4 w-4 mr-2 animate-spin" />{tr('กำลังลงทะเบียน...')}</>
          ) : (
            tr('ลงทะเบียน')
          )}
        </Button>
      </div>
    </div>
  );
}
