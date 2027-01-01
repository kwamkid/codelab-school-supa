'use client';
import { authFetch } from '@/lib/auth-fetch'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormSelect } from '@/components/ui/form-select';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { TimeRangePicker } from '@/components/ui/time-range-picker';
import { GradeLevelCombobox } from '@/components/ui/grade-level-combobox';
import { SchoolNameCombobox } from '@/components/ui/school-name-combobox';
import { FormSheet, FormSection, FieldGrid, Field, FormActions } from '@/components/ui/form-layout';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { DetailRows, DetailRow } from '@/components/ui/detail-panel';
import { PageHeader } from '@/components/ui/page-header';
import { Pill } from '@/components/ui/pill';
import { Tooltip } from '@/components/ui/tooltip';
import { SubjectSelector } from './subject-selector';
import { ParentSearchInput, ParentSearchSelection } from './parent-search-input';
import { cn } from '@/lib/utils';
import { calculateAge } from '@/lib/utils';
import {
  ArrowLeft, Save, Plus, Trash2, User, Loader2, AlertCircle, CheckCircle2, XCircle,
  ChevronRight, ChevronLeft, CheckCircle, GraduationCap, CalendarClock,
} from 'lucide-react';
import { toast } from 'sonner';
import { Subject, Teacher, Branch, Room, Student } from '@/types/models';
import { getSubjects } from '@/lib/services/subjects';
import { getBranches, getActiveBranches } from '@/lib/services/branches';
import { getTeachers } from '@/lib/services/teachers';
import { getRoomsByBranch } from '@/lib/services/rooms';
import { createTrialBooking, createTrialSession } from '@/lib/services/trial-bookings';
import { AvailabilityIssue } from '@/lib/utils/availability';
import { getMetaClickIds } from '@/lib/fb/click-ids';
import { SubjectBadge } from '@/components/ui/subject-badge';
import { FORM_TEST_FAMILY } from '@/lib/form-test-sample';
import { said, tr } from '@/lib/i18n/parent'

interface StudentForm {
  id: string; // stable key
  name: string;
  birthdate: string;
  schoolName: string;
  gradeLevel: string;
  subjectInterests: string[];
}

export interface TrialBookingFormProps {
  context: 'admin' | 'liff' | 'chat';
  prefill?: {
    parentName?: string;
    parentPhone?: string;
    parentEmail?: string;
    branchId?: string;
    contactId?: string;
    conversationId?: string;
    parentId?: string;
  };
  onSuccess?: (bookingId: string) => void;
  onCancel?: () => void;
  /** LIFF context only — admin test mode ("ทดลองกรอกฟอร์ม", app/form-test/trial): send here instead of
   *  /api/liff/trial-booking; the form starts filled with the sample family (lib/form-test-sample.ts) */
  submit?: (body: any) => Promise<{ bookingId: string }>;
}

let nextStudentId = Date.now();
function makeStudent(): StudentForm {
  return { id: `s-${nextStudentId++}`, name: '', birthdate: '', schoolName: '', gradeLevel: '', subjectInterests: [] };
}

// Section of the form — must be outside the main component to avoid re-mount on every render.
// Admin/LIFF: a FormSection inside one FormSheet. Chat side panel: no frame, no extra padding.
function Section({ children, title, icon, description, action, isChat }: {
  children: React.ReactNode; title: string; icon?: LucideIcon; description?: React.ReactNode; action?: React.ReactNode; isChat?: boolean;
}) {
  if (isChat) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-gray-700 dark:text-gray-200">{title}</h3>
            {description && <p className="text-sm text-gray-500">{description}</p>}
          </div>
          {action}
        </div>
        {children}
      </div>
    );
  }
  return <FormSection title={title} icon={icon} description={description} action={action}>{children}</FormSection>;
}

export function TrialBookingForm({ context, prefill: prefillProp, onSuccess, onCancel, submit }: TrialBookingFormProps) {
  const prefill = submit && !prefillProp
    ? { parentName: FORM_TEST_FAMILY.parentName, parentPhone: FORM_TEST_FAMILY.phone }
    : prefillProp;
  const isAdmin = context === 'admin';
  const isLiff = context === 'liff';
  const isChat = context === 'chat';
  const showSessionStep = !isLiff;

  // Loading & data
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submitGuardRef = useRef(false);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);

  // Step state: 1=parent, 2=students, 3=session
  const [step, setStep] = useState(1);
  const [showSuccess, setShowSuccess] = useState(false);

  // Inline validation errors: key = field name, value = error message
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Step 1: Parent
  const [parentMode, setParentMode] = useState<'search' | 'linked'>('search');
  const [selectedParentId, setSelectedParentId] = useState(prefill?.parentId || '');
  const [parentName, setParentName] = useState(prefill?.parentName || '');
  const [parentPhone, setParentPhone] = useState(prefill?.parentPhone || '');
  const [selectedBranch, setSelectedBranch] = useState(prefill?.branchId || '');
  const [existingStudents, setExistingStudents] = useState<Student[]>([]);

  // Step 2: Students (with sub-steps)
  const [students, setStudents] = useState<StudentForm[]>(() => {
    if (!submit) return [makeStudent()];
    const k = FORM_TEST_FAMILY.kids[0];
    return [{ ...makeStudent(), name: k.name, birthdate: k.birthdate, schoolName: k.schoolName, gradeLevel: k.gradeLevel }];
  });
  const [activeStudentIdx, setActiveStudentIdx] = useState(0);
  const [contactNote, setContactNote] = useState('');

  // Step 3: Session scheduling
  const [sessionData, setSessionData] = useState({
    studentIndex: 0,
    subjectId: '',
    scheduledDate: '',
    startTime: '10:00',
    endTime: '11:00',
    teacherId: '',
    roomId: '',
  });
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [availabilityIssues, setAvailabilityIssues] = useState<AvailabilityIssue[]>([]);

  // Total steps
  const totalSteps = showSessionStep ? 3 : 2;

  // Load data
  useEffect(() => {
    const load = async () => {
      try {
        const [subjectsData, branchesData] = await Promise.all([
          getSubjects(),
          isLiff ? getActiveBranches() : getBranches(),
        ]);
        setSubjects(subjectsData.filter((s) => s.isActive));
        setBranches(branchesData.filter((b) => b.isActive));
        if (showSessionStep) {
          const teachersData = await getTeachers();
          setTeachers(teachersData.filter((t) => t.isActive));
        }
      } catch {
        toast.error(tr('ไม่สามารถโหลดข้อมูลได้'));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  // Set default branch from prefill
  useEffect(() => {
    if (prefill?.branchId && !selectedBranch && branches.length > 0) {
      if (branches.find((b) => b.id === prefill.branchId)) {
        setSelectedBranch(prefill.branchId!);
      }
    }
  }, [prefill?.branchId, branches, selectedBranch]);


  // Load rooms when branch changes
  useEffect(() => {
    if (!selectedBranch || !showSessionStep) return;
    getRoomsByBranch(selectedBranch)
      .then((data) => setRooms(data.filter((r) => r.isActive)))
      .catch(() => setRooms([]));
  }, [selectedBranch, showSessionStep]);

  // Auto-calculate end time
  useEffect(() => {
    if (sessionData.startTime) {
      const [h, m] = sessionData.startTime.split(':').map(Number);
      const endH = h + 1;
      if (endH < 24) {
        setSessionData((prev) => ({
          ...prev,
          endTime: `${endH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`,
        }));
      }
    }
  }, [sessionData.startTime]);

  // Availability check (debounced)
  useEffect(() => {
    if (!showSessionStep) return;
    const { scheduledDate, startTime, endTime, teacherId, roomId } = sessionData;
    if (!scheduledDate || !startTime || !endTime || !selectedBranch || !roomId || !teacherId) {
      setAvailabilityIssues([]);
      return;
    }
    setCheckingAvailability(true);
    const timer = setTimeout(async () => {
      try {
        const { checkAvailability } = await import('@/lib/utils/availability');
        const result = await checkAvailability({
          date: new Date(scheduledDate), startTime, endTime,
          branchId: selectedBranch, roomId, teacherId, excludeType: 'trial',
        });
        setAvailabilityIssues(result.available ? [] : result.reasons);
      } catch { /* ignore */ } finally { setCheckingAvailability(false); }
    }, 500);
    return () => clearTimeout(timer);
  }, [sessionData, selectedBranch, showSessionStep]);

  // Filter teachers by subject + branch
  const availableTeachers = useMemo(
    () => teachers.filter((t) =>
      (!sessionData.subjectId || t.specialties.includes(sessionData.subjectId)) &&
      (!selectedBranch || t.availableBranches.includes(selectedBranch))
    ),
    [teachers, sessionData.subjectId, selectedBranch]
  );

  // ─── Student helpers (stable callbacks) ───
  const updateStudent = useCallback((idx: number, field: keyof StudentForm, value: any) => {
    setStudents(prev => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], [field]: value };
      return updated;
    });
  }, []);

  const toggleSubject = useCallback((studentIdx: number, subjectId: string) => {
    setStudents(prev => {
      const updated = [...prev];
      const interests = updated[studentIdx].subjectInterests;
      updated[studentIdx] = {
        ...updated[studentIdx],
        subjectInterests: interests.includes(subjectId)
          ? interests.filter((id) => id !== subjectId)
          : [...interests, subjectId],
      };
      return updated;
    });
  }, []);

  const addStudent = useCallback(() => {
    setStudents(prev => {
      const newStudents = [...prev, makeStudent()];
      setActiveStudentIdx(newStudents.length - 1);
      return newStudents;
    });
  }, []);

  const removeStudent = useCallback((idx: number) => {
    setStudents(prev => {
      if (prev.length <= 1) return prev;
      const newStudents = prev.filter((_, i) => i !== idx);
      setActiveStudentIdx(Math.min(idx, newStudents.length - 1));
      return newStudents;
    });
  }, []);

  // ─── Parent search handler ───
  const handleParentSelect = useCallback((selection: ParentSearchSelection) => {
    setSelectedParentId(selection.parentId);
    setParentName(selection.parentName);
    setParentPhone(selection.parentPhone);
    setParentMode('linked');
    setExistingStudents(selection.students || []);
    // Pre-fill students from existing data
    if (selection.students && selection.students.length > 0) {
      const prefilled: StudentForm[] = selection.students.map((s) => ({
        id: `s-${nextStudentId++}`,
        name: s.name || '',
        birthdate: s.birthdate ? new Date(s.birthdate).toISOString().split('T')[0] : '',
        schoolName: s.schoolName || '',
        gradeLevel: s.gradeLevel || '',
        subjectInterests: [],
      }));
      setStudents(prefilled);
      setActiveStudentIdx(0);
    }
  }, []);

  const handleChangeParent = useCallback(() => {
    setSelectedParentId('');
    setParentName('');
    setParentPhone('');
    setParentMode('search');
    setExistingStudents([]);
    setStudents([makeStudent()]);
    setActiveStudentIdx(0);
  }, []);

  // ─── Clear single error on change ───
  const clearError = useCallback((key: string) => {
    setErrors(prev => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  // ─── Validation per step ───
  const validateStep = (s: number): boolean => {
    const newErrors: Record<string, string> = {};

    if (s === 1) {
      if (!selectedBranch) newErrors.branch = tr('กรุณาเลือกสาขา');
      if (!parentName.trim()) newErrors.parentName = tr('กรุณากรอกชื่อผู้ปกครอง');
      if (!parentPhone.trim()) {
        newErrors.parentPhone = tr('กรุณากรอกเบอร์โทรศัพท์');
      } else {
        const cleanPhone = parentPhone.replace(/[-\s]/g, '');
        if (!/^0[0-9]{8,9}$/.test(cleanPhone)) newErrors.parentPhone = tr('เบอร์โทรศัพท์ไม่ถูกต้อง');
      }
    }

    if (s === 2) {
      for (let i = 0; i < students.length; i++) {
        const st = students[i];
        if (!st.name.trim()) newErrors[`student_${i}_name`] = tr('กรุณากรอกชื่อนักเรียน');
        if (st.subjectInterests.length === 0) newErrors[`student_${i}_subjects`] = tr('กรุณาเลือกวิชาที่สนใจ');
      }
      // Navigate to the first student with an error
      const firstErrIdx = students.findIndex((_, i) => newErrors[`student_${i}_name`] || newErrors[`student_${i}_subjects`]);
      if (firstErrIdx >= 0) setActiveStudentIdx(firstErrIdx);
    }

    if (s === 3) {
      if (!sessionData.subjectId) newErrors.sessionSubject = tr('กรุณาเลือกวิชา');
      if (!sessionData.scheduledDate) newErrors.sessionDate = tr('กรุณาเลือกวันที่');
      if (!sessionData.teacherId) newErrors.sessionTeacher = tr('กรุณาเลือกครูผู้สอน');
      if (!sessionData.roomId) newErrors.sessionRoom = tr('กรุณาเลือกห้องเรียน');
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(prev => ({ ...prev, ...newErrors }));
      return false;
    }
    return true;
  };

  const goNext = () => { if (validateStep(step)) setStep(step + 1); };
  const goPrev = () => setStep(step - 1);

  // Error display helpers (messages render through <Field error>)
  const errCls = (key: string) => errors[key] ? 'border-red-500 ring-1 ring-red-500' : '';

  // ─── Submit ───
  const handleSubmit = async (withSession: boolean) => {
    if (submitGuardRef.current) return;
    // Validate all prior steps
    for (let s = 1; s <= Math.min(step, 2); s++) {
      if (!validateStep(s)) return;
    }

    if (withSession) {
      if (!validateStep(3)) return;
      if (availabilityIssues.length > 0) { toast.error(tr('ไม่สามารถจองเวลานี้ได้')); return; }
    }

    submitGuardRef.current = true;
    setSubmitting(true);

    try {
      const source = isLiff ? 'online' : isChat ? ('online' as const) : ('walkin' as const);
      const status = isAdmin ? 'contacted' : 'new';

      const bookingData: any = {
        source,
        parentName: parentName.trim(),
        parentPhone: parentPhone.replace(/[-\s]/g, ''),
        branchId: selectedBranch,
        students: students.map((s) => {
          const sd: any = { name: s.name.trim(), subjectInterests: s.subjectInterests };
          if (s.birthdate) sd.birthdate = new Date(s.birthdate);
          if (s.schoolName.trim()) sd.schoolName = s.schoolName.trim();
          if (s.gradeLevel.trim()) sd.gradeLevel = s.gradeLevel.trim();
          return sd;
        }),
        status,
        ...(isAdmin ? { contactedAt: new Date(), contactNote: contactNote.trim() || undefined } : {}),
        ...(contactNote.trim() && !isAdmin ? { contactNote: contactNote.trim() } : {}),
      };
      if (selectedParentId) bookingData.parentId = selectedParentId;

      let bookingId: string;
      if (isLiff) {
        // LIFF parents aren't staff, so createTrialBooking (adminMutation) 401s.
        // The public booking route inserts with the service role and fires the FB
        // conversion itself — so no client-side FB call on this path.
        const payload = {
          ...bookingData,
          ...(submit ? {} : getMetaClickIds()),
          students: bookingData.students.map((s: any) => ({
            ...s,
            birthdate: s.birthdate ? s.birthdate.toISOString() : undefined,
          })),
        };
        if (submit) {
          bookingId = (await submit(payload)).bookingId;
        } else {
          const res = await fetch('/api/liff/trial-booking', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const result = await res.json().catch(() => ({}));
          if (!res.ok || !result.bookingId) {
            throw new Error(said(result?.error) || tr('เกิดข้อผิดพลาดในการบันทึกข้อมูล'));
          }
          bookingId = result.bookingId;
        }
      } else {
        bookingId = await createTrialBooking(bookingData);

        try {
          await authFetch('/api/fb/send-conversion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event_type: 'trial',
              phone: parentPhone.replace(/[-\s]/g, ''),
              entity_id: bookingId,
              branch_id: selectedBranch,
              // From chat: ties the lead to the Messenger chat (click-to-Messenger ads)
              chat_contact_id: isChat ? prefill?.contactId : undefined,
            }),
          });
        } catch {}
      }

      if (withSession) {
        const selectedRoom = rooms.find((r) => r.id === sessionData.roomId);
        const studentForSession = students[sessionData.studentIndex] || students[0];
        await createTrialSession({
          bookingId,
          studentName: studentForSession.name.trim(),
          subjectId: sessionData.subjectId,
          scheduledDate: new Date(sessionData.scheduledDate),
          startTime: sessionData.startTime,
          endTime: sessionData.endTime,
          teacherId: sessionData.teacherId,
          branchId: selectedBranch,
          roomId: sessionData.roomId,
          roomName: selectedRoom?.name,
          status: 'scheduled',
        });
      }

      if (isLiff) {
        setShowSuccess(true);
      } else {
        toast.success(tr('บันทึกการจองทดลองเรียนสำเร็จ'));
        onSuccess?.(bookingId);
      }
    } catch (error: any) {
      console.error('Error creating booking:', error);
      toast.error(said(error?.message) || tr('เกิดข้อผิดพลาดในการบันทึกข้อมูล'));
    } finally {
      submitGuardRef.current = false;
      setSubmitting(false);
    }
  };

  // ─── LIFF success screen ───
  if (showSuccess) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
        <CheckCircle className="h-16 w-16 text-green-500 mb-4" />
        <h2 className="text-xl font-bold mb-2">{tr('ลงทะเบียนทดลองเรียนสำเร็จ!')}</h2>
        <p className="text-gray-600 mb-6">{tr('ทางสถาบันจะติดต่อกลับเพื่อนัดหมายเวลาเรียนทดลอง')}</p>
        {isLiff && (
          <Button onClick={() => { setShowSuccess(false); setStep(1); setStudents([makeStudent()]); setParentName(''); setParentPhone(''); setContactNote(''); setParentMode('search'); setSelectedParentId(''); setErrors({}); }}>
            {tr('ลงทะเบียนอีกครั้ง')}
          </Button>
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  // ─── Step labels ───
  const stepLabels = showSessionStep
    ? [tr('ผู้ปกครอง'), tr('นักเรียน'), tr('นัดหมาย')]
    : [tr('ผู้ปกครอง'), tr('นักเรียน')];

  // ─── Step indicator ───
  const stepIndicator = (
    <div className="flex flex-wrap items-center gap-1.5">
      {stepLabels.map((label, i) => {
        const stepNum = i + 1;
        const isActive = step === stepNum;
        const isDone = step > stepNum;
        return (
          <div key={i} className="flex items-center gap-1.5">
            {i > 0 && <div className={cn('h-px w-4 sm:w-6', isDone ? 'bg-green-400' : 'bg-gray-200 dark:bg-slate-700')} />}
            <button
              type="button"
              onClick={() => { if (isDone) setStep(stepNum); }}
              disabled={!isDone}
              className={cn(
                'px-3 py-1 rounded-full text-sm font-medium transition-colors',
                isActive && 'bg-gray-900 text-white dark:bg-white dark:text-gray-900',
                isDone && 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 cursor-pointer hover:bg-green-200',
                !isActive && !isDone && 'bg-gray-100 text-gray-400 dark:bg-slate-700 dark:text-gray-500',
              )}
            >
              {stepNum}. {label}
            </button>
          </div>
        );
      })}
    </div>
  );

  // ─── Navigation buttons (sticky bottom bar) ───
  const stepActions = (
    <FormActions>
      <div className="mr-auto">
        {step > 1 && (
          <Button type="button" variant="outline" onClick={goPrev}>
            <ChevronLeft className="h-4 w-4 mr-1" />{' '}{tr('กลับ')}
          </Button>
        )}
        {step === 1 && onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
            {isAdmin ? <><ArrowLeft className="h-4 w-4 mr-1" />{' '}{tr('กลับ')}</> : tr('ยกเลิก')}
          </Button>
        )}
      </div>
      {step === totalSteps ? (
        <>
          {showSessionStep && (
            <Button type="button" variant="outline" onClick={() => handleSubmit(false)} disabled={submitting}>
              {tr('บันทึกโดยไม่นัดเวลา')}
            </Button>
          )}
          <Button
            onClick={() => {
              if (showSessionStep) {
                const hasSession = !!(sessionData.subjectId && sessionData.scheduledDate && sessionData.teacherId && sessionData.roomId);
                if (hasSession && availabilityIssues.length > 0) { toast.error(tr('ไม่สามารถจองเวลานี้ได้')); return; }
                handleSubmit(hasSession);
              } else {
                handleSubmit(false);
              }
            }}
            disabled={submitting || (showSessionStep && checkingAvailability)}
            className={cn(isLiff ? 'bg-green-500 hover:bg-green-600' : 'bg-red-500 hover:bg-red-600')}
          >
            {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />{tr('กำลังบันทึก...')}</> : <><Save className="h-4 w-4 mr-2" />{tr('บันทึก')}</>}
          </Button>
        </>
      ) : (
        <Button onClick={goNext} className="bg-gray-900 hover:bg-gray-800 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100">
          {tr('ถัดไป')}{' '}<ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      )}
    </FormActions>
  );

  // Chat side panel is narrow → always one column there
  const gridCols = isChat ? 1 : 2;
  const studentHasError = (i: number) => !!(errors[`student_${i}_name`] || errors[`student_${i}_subjects`]);
  const subjectBadges = (ids: string[]) => ids.map((sid) => {
    const subject = subjects.find((s) => s.id === sid);
    return subject ? <SubjectBadge key={sid} name={subject.name} color={subject.color} size="sm" /> : null;
  });

  // ─── Active student for step 2 ───
  const activeStudent = students[activeStudentIdx];
  const sessionStudent = students[sessionData.studentIndex];
  const notesField = (
    <Field label={tr('หมายเหตุ (ถ้ามี)')} span="full">
      <Textarea value={contactNote} onChange={(e) => setContactNote(e.target.value)} placeholder={tr('เช่น ต้องการเรียนช่วงเย็นวันธรรมดา')} rows={2} />
    </Field>
  );

  const body = (
    <>
      {/* ══════════ STEP 1: Branch + Parent ══════════ */}
      {step === 1 && (
        <Section isChat={isChat} title={tr('ข้อมูลผู้ปกครอง')} icon={User}>
          <FieldGrid cols={gridCols}>
            <Field label={tr('สาขา')} required error={errors.branch} span="full">
              <FormSelect
                value={selectedBranch}
                onValueChange={(v) => { setSelectedBranch(v); clearError('branch'); }}
                placeholder={tr('เลือกสาขา')}
                options={branches.map((b) => ({ value: b.id, label: b.name }))}
                className={errCls('branch')}
              />
            </Field>

            {parentMode === 'linked' ? (
              <Field label={tr('ผู้ปกครอง')} span="full">
                <div className="flex flex-wrap items-center gap-3">
                  <ParentInfo name={parentName} phone={parentPhone} show={['phone']} className="flex-1" />
                  <Pill tone="green" size="sm"><CheckCircle2 className="h-4 w-4" />{tr('เชื่อมแล้ว')}</Pill>
                  <Button type="button" variant="outline" onClick={handleChangeParent}>{tr('เปลี่ยน')}</Button>
                </div>
              </Field>
            ) : (
              <>
                <Field label={tr('ค้นหาผู้ปกครองเดิม')} span="full">
                  <ParentSearchInput onSelect={handleParentSelect} />
                </Field>
                <Field label={tr('ชื่อผู้ปกครอง')} required error={errors.parentName}>
                  <Input value={parentName} onChange={(e) => { setParentName(e.target.value); clearError('parentName'); }} placeholder={tr('ชื่อ-นามสกุล')} className={errCls('parentName')} />
                </Field>
                <Field label={tr('เบอร์โทร')} required error={errors.parentPhone}>
                  <Input type="tel" inputMode="tel" value={parentPhone} onChange={(e) => { setParentPhone(e.target.value); clearError('parentPhone'); }} placeholder="08x-xxx-xxxx" className={errCls('parentPhone')} />
                </Field>
              </>
            )}
          </FieldGrid>
        </Section>
      )}

      {/* ══════════ STEP 2: Students ══════════ */}
      {step === 2 && (
        <Section
          isChat={isChat}
          title={tr('ข้อมูลนักเรียน')}
          icon={GraduationCap}
          description={students.length > 1 ? tr('{0} คน — แตะรายชื่อเพื่อแก้ไขทีละคน', students.length) : undefined}
          action={
            <Button type="button" onClick={addStudent} variant="outline">
              <Plus className="h-4 w-4 mr-1" />{' '}{tr('เพิ่มนักเรียน')}
            </Button>
          }
        >
          {/* One row per child (when >1) — tap to edit, trash to remove */}
          {students.length > 1 && (
            <DetailRows>
              {students.map((s, idx) => {
                const isActive = idx === activeStudentIdx;
                return (
                  <DetailRow
                    key={s.id}
                    dotClassName={studentHasError(idx) ? 'bg-red-500' : isActive ? 'bg-primary' : 'bg-gray-300'}
                    right={
                      <Tooltip label={tr('ลบนักเรียนคนนี้')}>
                        <Button type="button" variant="ghost" size="icon" aria-label={tr('ลบนักเรียนคนนี้')} onClick={() => removeStudent(idx)} className="text-red-500 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </Tooltip>
                    }
                  >
                    <button type="button" onClick={() => setActiveStudentIdx(idx)} className="press-flat block w-full min-w-0 text-left">
                      <StudentInfo
                        student={{ name: s.name || tr('คนที่ {0}', idx + 1), birthdate: s.birthdate || null, schoolName: s.schoolName, gradeLevel: s.gradeLevel }}
                        show={['age', 'school', 'grade']}
                        size="sm"
                      />
                    </button>
                    {(isActive || studentHasError(idx) || s.subjectInterests.length > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isActive && <Pill tone="blue" size="sm">{tr('กำลังกรอก')}</Pill>}
                        {studentHasError(idx) && <Pill tone="red" size="sm">{tr('ยังกรอกไม่ครบ')}</Pill>}
                        {subjectBadges(s.subjectInterests)}
                      </div>
                    )}
                  </DetailRow>
                );
              })}
            </DetailRows>
          )}

          {/* Active student's fields */}
          {activeStudent && (
            <div className={cn('space-y-4', students.length > 1 && 'border-t pt-4')}>
              {students.length > 1 && (
                <p className="font-medium text-gray-700 dark:text-gray-200">
                  {tr('คนที่ {0}{1}', activeStudentIdx + 1, activeStudent.name ? `: ${activeStudent.name}` : '')}
                </p>
              )}
              <FieldGrid cols={gridCols}>
                <Field label={tr('ชื่อนักเรียน')} required error={errors[`student_${activeStudentIdx}_name`]}>
                  <Input
                    value={activeStudent.name}
                    onChange={(e) => { updateStudent(activeStudentIdx, 'name', e.target.value); clearError(`student_${activeStudentIdx}_name`); }}
                    placeholder={tr('ชื่อ-นามสกุล')}
                    className={errCls(`student_${activeStudentIdx}_name`)}
                  />
                </Field>
                <Field label={tr('วันเกิด')} hint={activeStudent.birthdate ? tr('อายุ {0} ปี', calculateAge(new Date(activeStudent.birthdate))) : undefined}>
                  <DateRangePicker
                    mode="single"
                    value={activeStudent.birthdate}
                    onChange={(d) => updateStudent(activeStudentIdx, 'birthdate', d || '')}
                    maxDate={new Date()}
                    placeholder={tr('เลือกวันที่')}
                  />
                </Field>
                <Field label={tr('โรงเรียน')}>
                  <SchoolNameCombobox
                    value={activeStudent.schoolName}
                    onChange={(v) => updateStudent(activeStudentIdx, 'schoolName', v)}
                    placeholder={tr('พิมพ์ชื่อโรงเรียน...')}
                  />
                </Field>
                <Field label={tr('ระดับชั้น')}>
                  <GradeLevelCombobox
                    value={activeStudent.gradeLevel}
                    onChange={(v) => updateStudent(activeStudentIdx, 'gradeLevel', v)}
                    placeholder={tr('เลือกหรือพิมพ์ระดับชั้น...')}
                  />
                </Field>
                <Field label={tr('วิชาที่สนใจ')} required error={errors[`student_${activeStudentIdx}_subjects`]} span="full">
                  <div className={errors[`student_${activeStudentIdx}_subjects`] ? 'rounded-lg border border-red-500 ring-1 ring-red-500 p-2' : ''}>
                    <SubjectSelector
                      key={`subjects-${activeStudent.id}`}
                      subjects={subjects}
                      selectedSubjects={students[activeStudentIdx]?.subjectInterests ?? []}
                      onToggle={(id) => {
                        const idx = activeStudentIdx;
                        setStudents(prev => {
                          const updated = [...prev];
                          const interests = updated[idx].subjectInterests;
                          updated[idx] = {
                            ...updated[idx],
                            subjectInterests: interests.includes(id)
                              ? interests.filter((sid) => sid !== id)
                              : [...interests, id],
                          };
                          return updated;
                        });
                        clearError(`student_${idx}_subjects`);
                      }}
                      compact={isChat}
                    />
                  </div>
                </Field>
                {/* Notes (LIFF — no session step) */}
                {!showSessionStep && notesField}
              </FieldGrid>
            </div>
          )}
        </Section>
      )}

      {/* ══════════ STEP 3: Session scheduling ══════════ */}
      {step === 3 && showSessionStep && (
        <Section isChat={isChat} title={tr('นัดหมายทดลองเรียน')} icon={CalendarClock}>
          {/* Student picker (if multiple) */}
          {students.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {students.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSessionData((prev) => ({ ...prev, studentIndex: idx, subjectId: '' }))}
                  className={cn(
                    'px-3 py-1.5 text-sm rounded-full border transition-colors',
                    sessionData.studentIndex === idx
                      ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900'
                      : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50 dark:bg-slate-800 dark:text-gray-300 dark:border-slate-600'
                  )}
                >
                  {s.name || tr('นักเรียนคนที่ {0}', idx + 1)}
                </button>
              ))}
            </div>
          )}

          {/* Who is booked + what they're interested in */}
          {sessionStudent && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <StudentInfo
                student={{ name: sessionStudent.name, birthdate: sessionStudent.birthdate || null, schoolName: sessionStudent.schoolName, gradeLevel: sessionStudent.gradeLevel }}
                show={['age', 'school', 'grade']}
              />
              {sessionStudent.subjectInterests.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm text-gray-500">{tr('สนใจ')}</span>
                  {subjectBadges(sessionStudent.subjectInterests)}
                </div>
              )}
            </div>
          )}

          <FieldGrid cols={gridCols}>
            <Field label={tr('วิชา')} required error={errors.sessionSubject}>
              <FormSelect
                value={sessionData.subjectId}
                onValueChange={(v) => { setSessionData((prev) => ({ ...prev, subjectId: v })); clearError('sessionSubject'); }}
                placeholder={tr('เลือกวิชา')}
                options={subjects.map((s) => ({ value: s.id, label: s.name, color: s.color }))}
                className={errCls('sessionSubject')}
              />
            </Field>
            <Field label={tr('วันที่')} required error={errors.sessionDate}>
              <DateRangePicker
                mode="single"
                value={sessionData.scheduledDate}
                onChange={(d) => { setSessionData((prev) => ({ ...prev, scheduledDate: d || '' })); clearError('sessionDate'); }}
                minDate={new Date()}
                placeholder={tr('เลือกวันที่')}
              />
            </Field>
            <Field label={tr('เวลา')} required span="full">
              <TimeRangePicker
                startTime={sessionData.startTime}
                endTime={sessionData.endTime}
                onStartTimeChange={(v) => setSessionData((prev) => ({ ...prev, startTime: v }))}
                onEndTimeChange={(v) => setSessionData((prev) => ({ ...prev, endTime: v }))}
              />
            </Field>
            <Field label={tr('ครูผู้สอน')} required error={errors.sessionTeacher}>
              <FormSelect
                value={sessionData.teacherId}
                onValueChange={(v) => { setSessionData((prev) => ({ ...prev, teacherId: v })); clearError('sessionTeacher'); }}
                placeholder={tr('เลือกครู')}
                options={availableTeachers.map((t) => ({ value: t.id, label: t.nickname || t.name }))}
                className={errCls('sessionTeacher')}
              />
            </Field>
            <Field label={tr('ห้องเรียน')} required error={errors.sessionRoom}>
              <FormSelect
                value={sessionData.roomId}
                onValueChange={(v) => { setSessionData((prev) => ({ ...prev, roomId: v })); clearError('sessionRoom'); }}
                placeholder={rooms.length ? tr('เลือกห้อง') : tr('เลือกสาขาก่อน')}
                options={rooms.map((r) => ({ value: r.id, label: tr('{0} (จุ {1} คน)', r.name, r.capacity) }))}
                className={errCls('sessionRoom')}
              />
            </Field>

            {/* Availability status — one inline line, no boxed alert */}
            {checkingAvailability ? (
              <p className="col-span-full flex items-center gap-2 text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />{' '}{tr('กำลังตรวจสอบห้องว่าง...')}
              </p>
            ) : availabilityIssues.length > 0 ? (
              <div className="col-span-full space-y-1 text-red-600">
                <p className="flex items-center gap-2 font-medium"><AlertCircle className="h-4 w-4 shrink-0" />{tr('ไม่สามารถจองเวลานี้ได้')}</p>
                {availabilityIssues.map((issue, i) => (
                  <p key={i} className="flex items-start gap-2 pl-6 text-sm">
                    <XCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{issue.message}</span>
                  </p>
                ))}
              </div>
            ) : (
              sessionData.scheduledDate && sessionData.startTime && sessionData.endTime && sessionData.teacherId && sessionData.roomId && (
                <p className="col-span-full flex items-center gap-2 text-green-700 dark:text-green-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />{' '}{tr('เวลานี้สามารถจองได้')}
                </p>
              )
            )}

            {notesField}
          </FieldGrid>
        </Section>
      )}
    </>
  );

  return (
    <div className={cn('space-y-5', isAdmin && 'max-w-4xl')}>
      {isAdmin && <PageHeader title={tr('เพิ่มการจองทดลองเรียน')} backHref="/trial" />}

      {stepIndicator}

      {isChat ? <div className="space-y-4">{body}</div> : <FormSheet>{body}</FormSheet>}

      {stepActions}
    </div>
  );
}
