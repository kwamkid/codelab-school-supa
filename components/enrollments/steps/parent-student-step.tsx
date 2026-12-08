'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormSelect } from '@/components/ui/form-select';
import { Pill } from '@/components/ui/pill';
import { Tooltip } from '@/components/ui/tooltip';
import { DetailRows } from '@/components/ui/detail-panel';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { FormSheet, FormSection, FieldGrid, Field, FormActions } from '@/components/ui/form-layout';
import { Search, UserCheck, UserPlus, ChevronRight, ChevronLeft, Loader2, X, Plus, Trash2, User, GraduationCap, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { StepProps, StudentFormData, DEFAULT_STUDENT } from '../enrollment-types';
import { searchParentsUnified, ParentSearchResult, getStudentsByParent } from '@/lib/services/parents';
import { searchTrialBookings, TrialBookingSearchResult } from '@/lib/services/trial-bookings';
import { Parent, Student, TrialBooking } from '@/types/models';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { calculateAge, cn } from '@/lib/utils';

const GENDER_OPTIONS = [
  { value: 'M', label: 'ชาย' },
  { value: 'F', label: 'หญิง' },
];

type SearchResult =
  | { type: 'parent'; data: ParentSearchResult }
  | { type: 'trial'; data: TrialBookingSearchResult };

export default function ParentStudentStep({ formData, setFormData, onNext, onBack }: StepProps) {
  // --- Parent search state ---
  const [searchTerm, setSearchTerm] = useState(
    formData.source === 'trial' ? (formData.parentPhone || formData.parentName || '') : ''
  );
  const [searching, setSearching] = useState(false);
  const [searchDone, setSearchDone] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedParent, setSelectedParent] = useState<Parent | null>(null);
  const [selectedStudents, setSelectedStudents] = useState<Student[]>([]);
  const [selectedTrialBooking, setSelectedTrialBooking] = useState<TrialBooking | null>(null);
  const [manualMode, setManualMode] = useState(formData.source === 'new');
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const autoSearchedRef = useRef(false);

  // --- Search ---
  const doSearch = useCallback(async (term: string) => {
    if (term.trim().length < 2) {
      setResults([]);
      setSearchDone(false);
      return;
    }

    setSearching(true);
    setSearchDone(false);
    try {
      const combined: SearchResult[] = [];

      if (formData.source === 'trial') {
        const trialResults = await searchTrialBookings(term);
        for (const t of trialResults) {
          combined.push({ type: 'trial', data: t });
        }
      } else {
        const [parentResults, trialResults] = await Promise.all([
          searchParentsUnified(term),
          searchTrialBookings(term),
        ]);
        for (const p of parentResults) {
          combined.push({ type: 'parent', data: p });
        }
        const parentPhones = new Set(parentResults.map(p => p.parent.phone));
        for (const t of trialResults) {
          if (!parentPhones.has(t.booking.parentPhone)) {
            combined.push({ type: 'trial', data: t });
          }
        }
      }

      setResults(combined);
      setSearchDone(true);
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setSearching(false);
    }
  }, [formData.source]);

  // Auto-search on mount ONLY when coming from trial (phone is pre-filled)
  useEffect(() => {
    if (autoSearchedRef.current) return;
    if (formData.source !== 'trial') return; // Only auto-search for trial source
    const term = formData.parentPhone || formData.parentName;
    if (!term || term.trim().length < 2) return;
    autoSearchedRef.current = true;

    (async () => {
      setSearching(true);
      try {
        const parentResults = await searchParentsUnified(term);

        if (parentResults.length > 0) {
          const best = parentResults[0];
          setSelectedParent(best.parent);
          setSelectedStudents(best.students);
          setResults(parentResults.map(p => ({ type: 'parent' as const, data: p })));
          setSearchDone(true);

          setFormData(prev => {
            let updatedStudents = [...prev.students];

            if (best.students.length === 1) {
              // Auto-select the only student
              const s = best.students[0];
              updatedStudents[0] = {
                ...updatedStudents[0],
                mode: 'existing' as const,
                existingStudentId: s.id,
                name: s.name,
                nickname: s.nickname,
                birthdate: s.birthdate instanceof Date
                  ? s.birthdate.toISOString().split('T')[0]
                  : new Date(s.birthdate).toISOString().split('T')[0],
                gender: s.gender,
                schoolName: s.schoolName || '',
                gradeLevel: s.gradeLevel || '',
                allergies: s.allergies || '',
                specialNeeds: s.specialNeeds || '',
              };
            } else {
              // Multiple students — try to match by name from trial data
              updatedStudents = prev.students.map(st => {
                if (st.mode === 'existing' && st.existingStudentId) return st;
                const match = best.students.find(es =>
                  es.name === st.name ||
                  (es.nickname && st.nickname && es.nickname === st.nickname)
                );
                if (match) {
                  return {
                    ...st,
                    mode: 'existing' as const,
                    existingStudentId: match.id,
                    name: match.name,
                    nickname: match.nickname,
                    birthdate: match.birthdate instanceof Date
                      ? match.birthdate.toISOString().split('T')[0]
                      : new Date(match.birthdate).toISOString().split('T')[0],
                    gender: match.gender,
                    schoolName: match.schoolName || st.schoolName,
                    gradeLevel: match.gradeLevel || st.gradeLevel,
                    allergies: match.allergies || '',
                    specialNeeds: match.specialNeeds || '',
                  };
                }
                return st;
              });
            }

            return {
              ...prev,
              parentMode: 'existing',
              existingParentId: best.parent.id,
              parentName: best.parent.displayName,
              parentPhone: best.parent.phone,
              parentEmail: best.parent.email || '',
              students: updatedStudents,
            };
          });
        } else {
          // No existing parent found — show new parent form with pre-filled data
          setManualMode(true);
          setSearchDone(true);
        }
      } catch (error) {
        console.error('Auto-search error:', error);
        setManualMode(true);
        setSearchDone(true);
      } finally {
        setSearching(false);
      }
    })();
  }, [formData.parentPhone, formData.parentName]);

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setSelectedParent(null);
    setSelectedTrialBooking(null);
    setManualMode(false);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(value), 400);
  };

  const handleSelectParent = (result: ParentSearchResult) => {
    setSelectedParent(result.parent);
    setSelectedTrialBooking(null);
    setSelectedStudents(result.students);
    setManualMode(false);

    setFormData(prev => {
      let students = [...prev.students];

      // Auto-select student if parent has exactly 1 student
      if (result.students.length === 1) {
        const s = result.students[0];
        students[0] = {
          ...students[0],
          mode: 'existing' as const,
          existingStudentId: s.id,
          name: s.name,
          nickname: s.nickname,
          birthdate: s.birthdate instanceof Date
            ? s.birthdate.toISOString().split('T')[0]
            : new Date(s.birthdate).toISOString().split('T')[0],
          gender: s.gender,
          schoolName: s.schoolName || '',
          gradeLevel: s.gradeLevel || '',
          allergies: s.allergies || '',
          specialNeeds: s.specialNeeds || '',
        };
      }

      return {
        ...prev,
        parentMode: 'existing',
        existingParentId: result.parent.id,
        parentName: result.parent.displayName,
        parentPhone: result.parent.phone,
        parentEmail: result.parent.email || '',
        students,
      };
    });
  };

  const handleSelectTrialBooking = (result: TrialBookingSearchResult) => {
    setSelectedTrialBooking(result.booking);
    setSelectedParent(null);
    setSelectedStudents([]);
    setManualMode(false);

    // Auto-fill student data from trial booking
    const trialStudents = result.booking.students || [];

    setFormData(prev => ({
      ...prev,
      parentMode: 'new',
      existingParentId: undefined,
      parentName: result.booking.parentName,
      parentPhone: result.booking.parentPhone,
      parentEmail: result.booking.parentEmail || '',
      students: trialStudents.length > 0
        ? trialStudents.map(s => ({
            ...DEFAULT_STUDENT,
            name: s.name || '',
            birthdate: s.birthdate ? new Date(s.birthdate).toISOString().split('T')[0] : '',
            schoolName: s.schoolName || '',
            gradeLevel: s.gradeLevel || '',
          }))
        : prev.students,
    }));
  };

  const handleNewParent = () => {
    setSelectedParent(null);
    setSelectedTrialBooking(null);
    setSelectedStudents([]);
    setManualMode(true);

    const cleanTerm = searchTerm.replace(/[-\s]/g, '');
    const isPhone = /^0[0-9]{7,9}$/.test(cleanTerm);

    setFormData(prev => ({
      ...prev,
      parentMode: 'new',
      existingParentId: undefined,
      parentPhone: isPhone ? cleanTerm : prev.parentPhone,
      parentName: !isPhone ? searchTerm : prev.parentName,
    }));
  };

  const handleClearSelection = () => {
    setSelectedParent(null);
    setSelectedTrialBooking(null);
    setSelectedStudents([]);
    setManualMode(false);
    setFormData(prev => ({
      ...prev,
      parentMode: 'new',
      existingParentId: undefined,
      parentName: '',
      parentEmail: '',
      emergencyPhone: '',
    }));
  };

  // --- Student helpers ---
  const updateStudent = (index: number, updates: Partial<StudentFormData>) => {
    setFormData(prev => ({
      ...prev,
      students: prev.students.map((s, i) =>
        i === index ? { ...s, ...updates } : s
      ),
    }));
  };

  const selectExistingStudent = (index: number, student: Student) => {
    updateStudent(index, {
      mode: 'existing',
      existingStudentId: student.id,
      name: student.name,
      nickname: student.nickname,
      birthdate: student.birthdate instanceof Date
        ? student.birthdate.toISOString().split('T')[0]
        : new Date(student.birthdate).toISOString().split('T')[0],
      gender: student.gender,
      schoolName: student.schoolName || '',
      gradeLevel: student.gradeLevel || '',
      allergies: student.allergies || '',
      specialNeeds: student.specialNeeds || '',
    });
  };

  const addStudent = () => {
    setFormData(prev => ({
      ...prev,
      students: [...prev.students, { ...DEFAULT_STUDENT }],
    }));
  };

  const removeStudent = (index: number) => {
    if (formData.students.length <= 1) {
      toast.error('ต้องมีนักเรียนอย่างน้อย 1 คน');
      return;
    }
    setFormData(prev => ({
      ...prev,
      students: prev.students.filter((_, i) => i !== index),
    }));
  };

  // --- Validation ---
  const validate = (): boolean => {
    const newErrors: Record<string, boolean> = {};
    let firstError = '';

    // Parent validation
    if (formData.parentMode !== 'existing' || !formData.existingParentId) {
      if (!formData.parentName.trim()) {
        newErrors['parentName'] = true;
        if (!firstError) firstError = 'กรุณากรอกชื่อผู้ปกครอง';
      }
      const phone = formData.parentPhone.replace(/[-\s]/g, '');
      if (!/^0[0-9]{8,9}$/.test(phone)) {
        newErrors['parentPhone'] = true;
        if (!firstError) firstError = 'เบอร์โทรไม่ถูกต้อง (ต้องขึ้นต้นด้วย 0 และมี 9-10 หลัก)';
      }
    }

    // Picker mode — must select a student
    if (selectedStudents.length > 1) {
      if (formData.students[0]?.mode !== 'existing' || !formData.students[0]?.existingStudentId) {
        if (!firstError) firstError = 'กรุณาเลือกนักเรียนที่จะลงทะเบียน';
      }
    }

    // Student validation
    for (let i = 0; i < formData.students.length; i++) {
      const s = formData.students[i];
      if (s.mode === 'existing' && s.existingStudentId) continue;
      if (!s.name.trim()) {
        newErrors[`student_${i}_name`] = true;
        if (!firstError) firstError = `กรุณากรอกชื่อนักเรียนคนที่ ${i + 1}`;
      }
      if (!s.nickname.trim()) {
        newErrors[`student_${i}_nickname`] = true;
        if (!firstError) firstError = `กรุณากรอกชื่อเล่นนักเรียนคนที่ ${i + 1}`;
      }
      if (!s.birthdate) {
        newErrors[`student_${i}_birthdate`] = true;
        if (!firstError) firstError = `กรุณาเลือกวันเกิดนักเรียนคนที่ ${i + 1}`;
      } else {
        const age = calculateAge(new Date(s.birthdate));
        if (age < 3 || age > 20) {
          newErrors[`student_${i}_birthdate`] = true;
          if (!firstError) firstError = `อายุนักเรียนคนที่ ${i + 1} ไม่อยู่ในช่วงที่รองรับ (3-20 ปี)`;
        }
      }
    }

    setErrors(newErrors);
    if (firstError) {
      toast.error(firstError);
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (validate()) onNext();
  };

  const matchLabel = (matchedVia: string) => {
    switch (matchedVia) {
      case 'parent_name': return 'ชื่อผู้ปกครอง';
      case 'parent_phone': return 'เบอร์โทร';
      case 'student_name': return 'ชื่อนักเรียน';
      default: return '';
    }
  };

  const hasSelection = selectedParent || selectedTrialBooking || manualMode;

  // --- Parent form fields (reusable) ---
  const setAddress = (key: keyof typeof formData.address, value: string) =>
    setFormData(prev => ({ ...prev, address: { ...prev.address, [key]: value } }));

  const renderParentForm = () => (
    <div className="space-y-4">
      <FieldGrid>
        <Field label="ชื่อ-นามสกุล" required error={errors['parentName'] ? 'กรุณากรอกชื่อผู้ปกครอง' : undefined}>
          <Input
            value={formData.parentName}
            onChange={e => {
              setFormData(prev => ({ ...prev, parentName: e.target.value }));
              if (errors['parentName']) setErrors(prev => ({ ...prev, parentName: false }));
            }}
            placeholder="ชื่อผู้ปกครอง"
            className={errors['parentName'] ? 'border-red-500' : ''}
          />
        </Field>
        <Field label="เบอร์โทร" required error={errors['parentPhone'] ? 'ขึ้นต้นด้วย 0 และมี 9-10 หลัก' : undefined}>
          <Input
            value={formData.parentPhone}
            onChange={e => {
              setFormData(prev => ({ ...prev, parentPhone: e.target.value }));
              if (errors['parentPhone']) setErrors(prev => ({ ...prev, parentPhone: false }));
            }}
            placeholder="0812345678"
            className={errors['parentPhone'] ? 'border-red-500' : ''}
          />
        </Field>
        <Field label="อีเมล">
          <Input
            value={formData.parentEmail}
            onChange={e => setFormData(prev => ({ ...prev, parentEmail: e.target.value }))}
            placeholder="email@example.com"
            type="email"
          />
        </Field>
        <Field label="เบอร์โทรฉุกเฉิน">
          <Input
            value={formData.emergencyPhone}
            onChange={e => setFormData(prev => ({ ...prev, emergencyPhone: e.target.value }))}
            placeholder="0812345678"
          />
        </Field>
      </FieldGrid>

      {/* Address */}
      <div className="space-y-3 border-t pt-4">
        <div className="font-medium text-gray-700 dark:text-gray-200">ที่อยู่</div>
        <FieldGrid cols={3}>
          <Field label="บ้านเลขที่">
            <Input value={formData.address.houseNumber} onChange={e => setAddress('houseNumber', e.target.value)} />
          </Field>
          <Field label="ถนน">
            <Input value={formData.address.street} onChange={e => setAddress('street', e.target.value)} />
          </Field>
          <Field label="แขวง/ตำบล">
            <Input value={formData.address.subDistrict} onChange={e => setAddress('subDistrict', e.target.value)} />
          </Field>
          <Field label="เขต/อำเภอ">
            <Input value={formData.address.district} onChange={e => setAddress('district', e.target.value)} />
          </Field>
          <Field label="จังหวัด">
            <Input value={formData.address.province} onChange={e => setAddress('province', e.target.value)} />
          </Field>
          <Field label="รหัสไปรษณีย์">
            <Input value={formData.address.postalCode} onChange={e => setAddress('postalCode', e.target.value)} />
          </Field>
        </FieldGrid>
      </div>
    </div>
  );

  // --- Student form for one student ---
  const renderStudentForm = (student: StudentFormData, index: number) => (
    <div className="space-y-4">
      {/* Select existing student if parent has students */}
      {selectedStudents.length > 0 && student.mode === 'new' && (
        <div className="space-y-2">
          <p className="flex items-center gap-1 font-medium text-blue-700">
            <UserCheck className="h-4 w-4" />
            เลือกนักเรียนที่มีอยู่แล้ว
          </p>
          <div className="flex flex-wrap gap-2">
            {selectedStudents
              .filter(es => !formData.students.some(
                (s, i) => i !== index && s.existingStudentId === es.id
              ))
              .map(es => (
                <Button key={es.id} variant="outline" onClick={() => selectExistingStudent(index, es)}>
                  {es.nickname} ({es.name})
                </Button>
              ))}
          </div>
        </div>
      )}

      {student.mode === 'existing' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StudentInfo
            student={{ name: student.name, nickname: student.nickname, birthdate: student.birthdate || null, schoolName: student.schoolName, gradeLevel: student.gradeLevel }}
            size="lg"
          />
          <Button variant="ghost" onClick={() => updateStudent(index, { mode: 'new', existingStudentId: undefined })}>
            เปลี่ยน
          </Button>
        </div>
      )}

      {student.mode === 'new' && (
        <FieldGrid>
          <Field label="ชื่อ-นามสกุล" required error={errors[`student_${index}_name`] ? 'กรุณากรอกชื่อ-นามสกุล' : undefined}>
            <Input
              value={student.name}
              onChange={e => {
                updateStudent(index, { name: e.target.value });
                if (errors[`student_${index}_name`]) setErrors(prev => ({ ...prev, [`student_${index}_name`]: false }));
              }}
              placeholder="ชื่อ นามสกุล"
              className={errors[`student_${index}_name`] ? 'border-red-500' : ''}
            />
          </Field>
          <Field label="ชื่อเล่น" required error={errors[`student_${index}_nickname`] ? 'กรุณากรอกชื่อเล่น' : undefined}>
            <Input
              value={student.nickname}
              onChange={e => {
                updateStudent(index, { nickname: e.target.value });
                if (errors[`student_${index}_nickname`]) setErrors(prev => ({ ...prev, [`student_${index}_nickname`]: false }));
              }}
              placeholder="ชื่อเล่น"
              className={errors[`student_${index}_nickname`] ? 'border-red-500' : ''}
            />
          </Field>
          <Field
            label="วันเกิด"
            required
            error={errors[`student_${index}_birthdate`] ? 'กรุณาเลือกวันเกิด (อายุ 3-20 ปี)' : undefined}
            hint={student.birthdate ? `อายุ ${calculateAge(new Date(student.birthdate))} ปี` : undefined}
          >
            <DateRangePicker
              mode="single"
              value={student.birthdate || undefined}
              onChange={(date) => {
                updateStudent(index, { birthdate: date || '' });
                if (errors[`student_${index}_birthdate`]) setErrors(prev => ({ ...prev, [`student_${index}_birthdate`]: false }));
              }}
              maxDate={new Date()}
              placeholder="เลือกวันเกิด"
            />
          </Field>
          <Field label="เพศ" required>
            <FormSelect
              value={student.gender}
              onValueChange={v => updateStudent(index, { gender: v as 'M' | 'F' })}
              options={GENDER_OPTIONS}
            />
          </Field>
          <Field label="โรงเรียน">
            <Input
              value={student.schoolName}
              onChange={e => updateStudent(index, { schoolName: e.target.value })}
              placeholder="ชื่อโรงเรียน"
            />
          </Field>
          <Field label="ระดับชั้น">
            <Input
              value={student.gradeLevel}
              onChange={e => updateStudent(index, { gradeLevel: e.target.value })}
              placeholder="ป.1, ม.1"
            />
          </Field>
        </FieldGrid>
      )}
    </div>
  );

  const newParentRow = (
    <button
      type="button"
      onClick={handleNewParent}
      className="press-flat flex w-full items-center gap-2 rounded-lg border border-dashed p-3 text-left transition-colors hover:border-yellow-300 hover:bg-yellow-50"
    >
      <UserPlus className="h-5 w-5 shrink-0 text-yellow-600" />
      <span className="font-medium text-yellow-700">สร้างผู้ปกครองใหม่</span>
    </button>
  );

  const parentTag = selectedParent
    ? <Pill tone="green" size="sm">เดิม</Pill>
    : selectedTrialBooking
    ? <Pill tone="blue" size="sm">ทดลองเรียน</Pill>
    : manualMode
    ? <Pill tone="amber" size="sm">ใหม่</Pill>
    : null;

  return (
    <div className="space-y-4">
      <FormSheet>
        {/* Search bar - hide for new customer */}
        {formData.source !== 'new' && (
          <FormSection title="ค้นหาผู้ปกครอง" icon={Search} description="พิมพ์อย่างน้อย 2 ตัวอักษรเพื่อค้นหา">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  type="search"
                  autoComplete="off"
                  value={searchTerm}
                  onChange={e => handleSearchChange(e.target.value)}
                  placeholder="ค้นหาด้วย ผู้ปกครอง, เบอร์โทร หรือเด็ก"
                  className="pl-10"
                />
              </div>
              {searching && <Loader2 className="h-5 w-5 animate-spin text-gray-400 self-center" />}
            </div>

            {/* Search Results */}
            {searchDone && results.length > 0 && !hasSelection && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-gray-600">ผลการค้นหา ({results.length} รายการ)</p>
                <DetailRows>
                  {results.map((result) => (
                    result.type === 'parent' ? (
                      <button
                        key={`p-${result.data.parent.id}`}
                        type="button"
                        onClick={() => handleSelectParent(result.data)}
                        className="press-flat block w-full space-y-1.5 rounded-lg px-2 py-3 text-left transition-colors hover:bg-green-50"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <ParentInfo name={result.data.parent.displayName} show={[]} />
                          <Pill tone="green" size="sm">ผู้ปกครองเดิม</Pill>
                          <Pill tone="gray" size="sm">ค้นจาก: {matchLabel(result.data.matchedVia)}</Pill>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-sm text-gray-500">
                          <span className="num">{result.data.parent.phone}</span>
                          {result.data.students.map(s => (
                            <Pill key={s.id} tone="gray" size="sm">{s.nickname} ({s.name})</Pill>
                          ))}
                        </div>
                      </button>
                    ) : (
                      <button
                        key={`t-${result.data.booking.id}`}
                        type="button"
                        onClick={() => handleSelectTrialBooking(result.data)}
                        className="press-flat block w-full space-y-1.5 rounded-lg px-2 py-3 text-left transition-colors hover:bg-blue-50"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <ParentInfo name={result.data.booking.parentName} show={[]} />
                          <Pill tone="blue" size="sm">จากทดลองเรียน</Pill>
                          <Pill tone="gray" size="sm">ค้นจาก: {matchLabel(result.data.matchedVia)}</Pill>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-sm text-gray-500">
                          <span className="num">{result.data.booking.parentPhone}</span>
                          {result.data.booking.students.map((s, i) => (
                            <Pill key={i} tone="gray" size="sm">{s.name}</Pill>
                          ))}
                        </div>
                      </button>
                    )
                  ))}
                </DetailRows>
                {newParentRow}
              </div>
            )}

            {searchDone && results.length === 0 && !hasSelection && (
              <div className="space-y-2">
                <p className="text-yellow-700">ไม่พบข้อมูลในระบบ</p>
                {newParentRow}
              </div>
            )}
          </FormSection>
        )}

        {hasSelection && (
          <>
            {/* Parent info */}
            <FormSection
              title={<span className="flex items-center gap-2">ผู้ปกครอง{parentTag}</span>}
              icon={User}
              action={
                <Tooltip label="ล้างการเลือกผู้ปกครอง">
                  <Button variant="ghost" size="icon" aria-label="ล้างการเลือกผู้ปกครอง" onClick={handleClearSelection}>
                    <X className="h-4 w-4" />
                  </Button>
                </Tooltip>
              }
            >
              {selectedParent ? (
                <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
                  <ParentInfo name={selectedParent.displayName} phone={selectedParent.phone} size="lg" />
                  {selectedParent.email && (
                    <span className="flex items-center gap-1.5 text-gray-600">
                      <Mail className="h-4 w-4 text-gray-400" />
                      {selectedParent.email}
                    </span>
                  )}
                </div>
              ) : (
                renderParentForm()
              )}
            </FormSection>

            {/* Student info */}
            {selectedParent && selectedStudents.length > 1 ? (
              <FormSection title="เลือกนักเรียนที่จะลงทะเบียน" icon={GraduationCap}>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {selectedStudents.map(student => {
                    const isSelected = formData.students[0]?.mode === 'existing' && formData.students[0]?.existingStudentId === student.id;
                    return (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => selectExistingStudent(0, student)}
                        className={cn(
                          'press-flat flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-all',
                          isSelected ? 'border-green-500 bg-green-50 ring-2 ring-green-500' : 'hover:border-green-300 hover:bg-green-50',
                        )}
                      >
                        <StudentInfo student={student} />
                        {isSelected && <UserCheck className="h-5 w-5 shrink-0 text-green-600" />}
                      </button>
                    );
                  })}
                </div>
              </FormSection>
            ) : (
              <>
                {formData.students.map((student, index) => (
                  <FormSection
                    key={index}
                    icon={GraduationCap}
                    title={
                      <span className="flex items-center gap-2">
                        นักเรียนคนที่ {index + 1}
                        {student.mode === 'existing' && <Pill tone="gray" size="sm">ข้อมูลเดิม</Pill>}
                      </span>
                    }
                    action={formData.students.length > 1 && (
                      <Tooltip label="ลบนักเรียนคนนี้">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="ลบนักเรียนคนนี้"
                          onClick={() => removeStudent(index)}
                          className="text-red-500 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </Tooltip>
                    )}
                  >
                    {renderStudentForm(student, index)}
                  </FormSection>
                ))}

                {formData.source !== 'trial' && (
                  <FormSection>
                    <Button variant="outline" onClick={addStudent}>
                      <Plus className="h-4 w-4" />
                      เพิ่มนักเรียน
                    </Button>
                  </FormSection>
                )}
              </>
            )}
          </>
        )}
      </FormSheet>

      {/* Navigation */}
      <FormActions className="justify-between">
        <Button variant="outline" onClick={onBack}>
          <ChevronLeft className="h-4 w-4" />
          ย้อนกลับ
        </Button>
        <Button onClick={handleNext} disabled={!hasSelection}>
          ถัดไป
          <ChevronRight className="h-4 w-4" />
        </Button>
      </FormActions>
    </div>
  );
}
