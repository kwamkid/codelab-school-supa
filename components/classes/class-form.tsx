'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Class, Branch, Subject, Teacher, Room } from '@/types/models';
import { createClass, updateClass, checkRoomAvailability, getEditableFields, regenerateClassSchedules } from '@/lib/services/classes';
import { getHolidaysForBranch } from '@/lib/services/holidays';
import { getActiveBranches } from '@/lib/services/branches';
import { getActiveSubjects } from '@/lib/services/subjects';
import { getTeachersByBranch } from '@/lib/services/teachers';
import { getActiveRoomsByBranch } from '@/lib/services/rooms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TimeRangePicker } from '@/components/ui/time-range-picker';
import { Label } from '@/components/ui/label';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { FormSheet, FormSection, FieldGrid, Field, FormActions } from '@/components/ui/form-layout';
import { DetailRows, DetailRow } from '@/components/ui/detail-panel';
import { Pill } from '@/components/ui/pill';
import { TeacherAvatar } from '@/components/ui/teacher-badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import SubjectSearchSelect from '@/components/ui/subject-search-select';
import { FormSelect } from '@/components/ui/form-select';
import { toast } from 'sonner';
import { Loader2, Save, X, Calendar, AlertCircle, Plus, Info, CheckCircle, Lock, BookOpen, Users, Activity, DoorOpen } from 'lucide-react';
import { NumberInput } from '@/components/ui/number-input';
import { CurrencyInput } from '@/components/ui/currency-input';
import Link from 'next/link';
import { usePageRefresh } from '@/hooks/usePageRefresh';
import { generateClassCode, getDayName, cn } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface ClassFormProps {
  classData?: Class;
  isEdit?: boolean;
}

const DAYS_OF_WEEK = [
  { value: 0, label: 'อาทิตย์', short: 'SUN' },
  { value: 1, label: 'จันทร์', short: 'MON' },
  { value: 2, label: 'อังคาร', short: 'TUE' },
  { value: 3, label: 'พุธ', short: 'WED' },
  { value: 4, label: 'พฤหัสบดี', short: 'THU' },
  { value: 5, label: 'ศุกร์', short: 'FRI' },
  { value: 6, label: 'เสาร์', short: 'SAT' },
];

export default function ClassForm({ classData, isEdit = false }: ClassFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [autoStatus, setAutoStatus] = useState<'draft' | 'published' | 'started' | null>(null);
  const [roomAvailability, setRoomAvailability] = useState<{
    checked: boolean;
    available: boolean;
    conflicts?: any[];
  }>({ checked: false, available: true });
  
  // เพิ่ม state สำหรับเก็บ editable fields
  const [editableFields, setEditableFields] = useState({
    basicInfo: true,
    schedule: true,
    resources: true,
    pricing: true,
    capacity: true,
    status: true
  });
  
  const [formData, setFormData] = useState({
    name: classData?.name || '',
    code: classData?.code || '',
    description: classData?.description || '',
    subjectId: classData?.subjectId || '',
    teacherId: classData?.teacherId || '',
    branchId: classData?.branchId || '',
    roomId: classData?.roomId || '',
    startDate: classData?.startDate ? new Date(classData.startDate).toISOString().split('T')[0] : '',
    endDate: classData?.endDate ? new Date(classData.endDate).toISOString().split('T')[0] : '',
    totalSessions: classData?.totalSessions || 12,
    daysOfWeek: classData?.daysOfWeek || [],
    startTime: classData?.startTime || '10:30',
    endTime: classData?.endTime || '12:30',
    maxStudents: classData?.maxStudents || 10,
    minStudents: classData?.minStudents || 3,
    enrolledCount: classData?.enrolledCount || 0,
    pricing: {
      pricePerSession: classData?.pricing?.pricePerSession || 0,
      totalPrice: classData?.pricing?.totalPrice || 15900,
      materialFee: classData?.pricing?.materialFee || 0,
      registrationFee: classData?.pricing?.registrationFee || 0,
    },
    status: classData?.status || 'draft',
  });

  // Editable fields are driven purely by enrollment (see getEditableFields):
  // no students → edit anything; has students → schedule/pricing/resources locked.
  useEffect(() => {
    if (isEdit && classData) {
      setEditableFields(getEditableFields(classData));
    }
  }, [isEdit, classData]);

  useEffect(() => {
    loadInitialData();
  }, []);

  // pull = re-read the pick lists, never lose what was filled in
  usePageRefresh(() => Promise.all([loadInitialData(), formData.branchId && loadBranchData(formData.branchId)]));

  useEffect(() => {
    // Load teachers and rooms when branch changes
    if (formData.branchId) {
      loadBranchData(formData.branchId);
    }
  }, [formData.branchId]);

  useEffect(() => {
    // Generate class code when branch and subject are selected
    if (formData.branchId && formData.subjectId && !isEdit) {
      const branch = branches.find(b => b.id === formData.branchId);
      const subject = subjects.find(s => s.id === formData.subjectId);
      if (branch && subject) {
        const code = generateClassCode(branch.code, subject.code, new Date());
        setFormData(prev => ({ ...prev, code }));
      }
    }
  }, [formData.branchId, formData.subjectId, branches, subjects, isEdit]);

  useEffect(() => {
    // Calculate price per session when total price or sessions change
    if (formData.pricing.totalPrice > 0 && formData.totalSessions > 0) {
      const pricePerSession = Math.round(formData.pricing.totalPrice / formData.totalSessions);
      setFormData(prev => ({
        ...prev,
        pricing: { ...prev.pricing, pricePerSession }
      }));
    }
  }, [formData.pricing.totalPrice, formData.totalSessions]);

  useEffect(() => {
    // Calculate end date based on start date, days of week, and total sessions
    if (formData.startDate && formData.daysOfWeek.length > 0 && formData.totalSessions > 0 && formData.branchId) {
      calculateEndDate();
    }
  }, [formData.startDate, formData.daysOfWeek, formData.totalSessions, formData.branchId]);

  // แก้ไข useEffect สำหรับตรวจสอบวันเริ่มต้นและกำหนดสถานะอัตโนมัติ
  useEffect(() => {
    if (formData.startDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const startDate = new Date(formData.startDate);
      startDate.setHours(0, 0, 0, 0);
      
      // ถ้าเป็นการสร้างใหม่ หรือ แก้ไขแต่สถานะเป็น draft/published
      if (!isEdit || (isEdit && (formData.status === 'draft' || formData.status === 'published'))) {
        // สถานะ draft ไม่ต้องเปลี่ยนอัตโนมัติ
        if (formData.status === 'draft') {
          setAutoStatus(null);
        } 
        // สถานะ published และวันเริ่มผ่านไปแล้ว
        else if (formData.status === 'published' && startDate <= today) {
          setAutoStatus('started');
          // อย่าเปลี่ยนสถานะอัตโนมัติ แค่แจ้งเตือน
        } else {
          setAutoStatus(null);
        }
      }
    }
  }, [formData.startDate, isEdit, formData.status]);

  // เพิ่ม useEffect สำหรับตรวจสอบห้องว่างอัตโนมัติเมื่อเลือกห้อง
  useEffect(() => {
    if (formData.roomId && formData.branchId && formData.startDate && formData.endDate && 
        formData.daysOfWeek.length > 0 && formData.startTime && formData.endTime) {
      checkRoomAvailabilityAuto();
    } else {
      // Reset availability if conditions not met
      setRoomAvailability({ checked: false, available: true });
    }
  }, [formData.roomId, formData.branchId, formData.startDate, formData.endDate, 
      formData.daysOfWeek, formData.startTime, formData.endTime]);

  const loadInitialData = async () => {
    try {
      const [branchesData, subjectsData] = await Promise.all([
        getActiveBranches(),
        getActiveSubjects()
      ]);
      setBranches(branchesData);
      setSubjects(subjectsData);
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('ไม่สามารถโหลดข้อมูลได้');
    }
  };

  const loadBranchData = async (branchId: string) => {
    try {
      const [teachersData, roomsData] = await Promise.all([
        getTeachersByBranch(branchId),
        getActiveRoomsByBranch(branchId)
      ]);
      setTeachers(teachersData);
      setRooms(roomsData);
      
      // Reset teacher and room if not available in new branch
      if (!teachersData.find(t => t.id === formData.teacherId)) {
        setFormData(prev => ({ ...prev, teacherId: '' }));
      }
      if (!roomsData.find(r => r.id === formData.roomId)) {
        setFormData(prev => ({ ...prev, roomId: '' }));
      }
    } catch (error) {
      console.error('Error loading branch data:', error);
    }
  };

  const calculateEndDate = async () => {
    try {
      const startDate = new Date(formData.startDate);
      let sessionCount = 0;
      const currentDate = new Date(startDate.getTime());
      
      // Get holidays for the branch
      const maxEndDate = new Date(startDate);
      maxEndDate.setMonth(maxEndDate.getMonth() + 6);
      
      const holidays = await getHolidaysForBranch(formData.branchId, startDate, maxEndDate);
      
      // Create a Set of holiday dates for faster lookup
      const holidayDates = new Set(
        holidays.map(h => new Date(h.date).toDateString())
      );
      
      while (sessionCount < formData.totalSessions) {
        const dayOfWeek = currentDate.getDay();
        
        // Check if it's a scheduled day and not a holiday
        if (formData.daysOfWeek.includes(dayOfWeek) && !holidayDates.has(currentDate.toDateString())) {
          sessionCount++;
        }
        
        if (sessionCount < formData.totalSessions) {
          currentDate.setDate(currentDate.getDate() + 1);
        }
      }
      
      setFormData(prev => ({
        ...prev,
        endDate: currentDate.toISOString().split('T')[0]
      }));
    } catch (error) {
      console.error('Error calculating end date:', error);
      // Fallback to simple calculation without holidays
      const startDate = new Date(formData.startDate);
      let sessionCount = 0;
      const currentDate = new Date(startDate.getTime());
      
      while (sessionCount < formData.totalSessions) {
        if (formData.daysOfWeek.includes(currentDate.getDay())) {
          sessionCount++;
        }
        if (sessionCount < formData.totalSessions) {
          currentDate.setDate(currentDate.getDate() + 1);
        }
      }
      
      setFormData(prev => ({
        ...prev,
        endDate: currentDate.toISOString().split('T')[0]
      }));
    }
  };

  const handleDayToggle = (day: number) => {
    setFormData(prev => ({
      ...prev,
      daysOfWeek: prev.daysOfWeek.includes(day)
        ? prev.daysOfWeek.filter(d => d !== day)
        : [...prev.daysOfWeek, day].sort((a, b) => a - b)
    }));
  };

  const checkRoomAvailabilityAuto = async () => {
    setCheckingAvailability(true);
    try {
      const result = await checkRoomAvailability(
        formData.branchId,
        formData.roomId,
        formData.daysOfWeek,
        formData.startTime,
        formData.endTime,
        new Date(formData.startDate),
        new Date(formData.endDate),
        isEdit ? classData?.id : undefined
      );

      setRoomAvailability({
        checked: true,
        available: result.available,
        conflicts: result.conflicts
      });
    } catch (error) {
      console.error('Error checking availability:', error);
      setRoomAvailability({
        checked: true,
        available: false,
        conflicts: []
      });
    } finally {
      setCheckingAvailability(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate
    if (!formData.name || !formData.subjectId || !formData.teacherId || 
        !formData.branchId || !formData.roomId || !formData.startDate) {
      toast.error('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน');
      return;
    }

    if (formData.daysOfWeek.length === 0) {
      toast.error('กรุณาเลือกวันที่เรียนอย่างน้อย 1 วัน');
      return;
    }

    if (formData.minStudents > formData.maxStudents) {
      toast.error('จำนวนนักเรียนขั้นต่ำต้องน้อยกว่าจำนวนสูงสุด');
      return;
    }

    if (!formData.endDate) {
      toast.error('กรุณารอให้ระบบคำนวณวันจบก่อน');
      return;
    }

    // Check room availability one more time before save
    if (!roomAvailability.available && editableFields.schedule) {
      toast.error('ห้องเรียนไม่ว่างในช่วงเวลานี้ กรุณาเลือกห้องอื่นหรือเปลี่ยนเวลา');
      return;
    }

    setLoading(true);

    try {
      const classPayload = {
        ...formData,
        startDate: new Date(formData.startDate),
        endDate: new Date(formData.endDate),
      };

      if (isEdit && classData?.id) {
        await updateClass(classData.id, classPayload);

        // Regenerate schedules whenever schedule fields are editable and changed.
        // editableFields.schedule already encodes permission (super admin always;
        // draft / published-with-no-students for everyone), and the schedule inputs
        // are disabled otherwise, so this auto-regen fires on any legitimate edit.
        if (editableFields.schedule) {
          const scheduleChanged =
            classData.startTime !== formData.startTime ||
            classData.endTime !== formData.endTime ||
            classData.startDate?.toISOString().slice(0, 10) !== formData.startDate ||
            classData.totalSessions !== formData.totalSessions ||
            JSON.stringify(classData.daysOfWeek) !== JSON.stringify(formData.daysOfWeek);

          if (scheduleChanged) {
            const result = await regenerateClassSchedules(classData.id, {
              startDate: new Date(formData.startDate),
              endDate: new Date(formData.endDate),
              daysOfWeek: formData.daysOfWeek,
              totalSessions: formData.totalSessions,
              branchId: formData.branchId,
            });
            toast.success(`สร้างตารางใหม่: ลบ ${result.deleted} ครั้ง, สร้าง ${result.created} ครั้ง`);
          }
        }

        toast.success('อัปเดตข้อมูลคลาสเรียบร้อยแล้ว');
      } else {
        await createClass(classPayload);
        toast.success('สร้างคลาสใหม่เรียบร้อยแล้ว');
      }
      
      router.push('/classes');
      router.refresh();
    } catch (error) {
      console.error('Error saving class:', error);
      toast.error(isEdit ? 'ไม่สามารถอัปเดตข้อมูลได้' : 'ไม่สามารถสร้างคลาสได้');
    } finally {
      setLoading(false);
    }
  };

  // Field label with a lock icon when the field is frozen (has students).
  const renderFieldLabel = (label: string, isEditable: boolean) => (
    <span className="inline-flex items-center gap-2">
      {label}
      {!isEditable && isEdit && <Lock className="h-4 w-4 text-gray-400" aria-label="ล็อกไว้" />}
    </span>
  );

  // "Nothing to pick yet" → plain line + add button (no inner box).
  const renderEmptyPick = (text: string, href: string, addLabel: string) => (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-gray-500">{text}</span>
      <Button asChild variant="outline">
        <Link href={href}>
          <Plus className="h-4 w-4 mr-1" />
          {addLabel}
        </Link>
      </Button>
    </div>
  );

  const pricePerSessionLabel =
    formData.totalSessions > 0 ? Math.round(formData.pricing.totalPrice / formData.totalSessions).toLocaleString() : 0;

  const durationHint = (() => {
    if (!formData.startTime || !formData.endTime) return null;
    const [sh, sm] = formData.startTime.split(':').map(Number);
    const [eh, em] = formData.endTime.split(':').map(Number);
    let mins = (eh * 60 + em) - (sh * 60 + sm);
    if (mins <= 0) mins += 24 * 60;
    const hours = Math.floor(mins / 60);
    const remainMins = mins % 60;
    const label = remainMins > 0 ? `${hours} ชม. ${remainMins} นาที` : `${hours} ชม.`;
    const isWarning = mins > 6 * 60;
    return (
      <span className={isWarning ? 'font-medium text-orange-600' : undefined}>
        {isWarning && <AlertCircle className="inline h-4 w-4 mr-1 -mt-0.5" />}
        ระยะเวลาเรียน {label}
        {isWarning && ' — เวลาเรียนมากกว่า 6 ชม. พิมพ์ถูกใช่มั้ยนะ?'}
      </span>
    );
  })();

  const hasRestrictions = isEdit && (!editableFields.schedule || !editableFields.pricing || !editableFields.resources);

  return (
    <form onSubmit={handleSubmit}>
      <div className="space-y-6">
        {/* Edit permission notice — driven by enrollment (getEditableFields).
            Has students → schedule/pricing/resources are frozen. */}
        {hasRestrictions && (
          <Alert className="app-panel border-yellow-200 bg-yellow-50">
            <AlertCircle className="h-4 w-4 text-yellow-700" />
            <AlertDescription className="text-yellow-800">
              {!editableFields.schedule ? (
                <p>
                  คลาสนี้มีนักเรียนลงทะเบียนแล้ว ({formData.enrolledCount} คน) — แก้ไขได้เฉพาะชื่อคลาส คำอธิบาย จำนวนนักเรียนสูงสุด และสถานะ
                  ส่วนวัน/เวลา/ราคา/ครู/ห้อง จะถูกล็อกไว้ (ช่องที่มีรูปกุญแจ)
                </p>
              ) : (
                <ul className="list-disc list-inside space-y-1">
                  {!editableFields.resources && <li>ไม่สามารถเปลี่ยนครู, ห้อง หรือสาขาได้</li>}
                  {!editableFields.pricing && <li>ไม่สามารถแก้ไขราคาได้</li>}
                  {formData.enrolledCount > 0 && <li>มีนักเรียนลงทะเบียนแล้ว {formData.enrolledCount} คน</li>}
                </ul>
              )}
            </AlertDescription>
          </Alert>
        )}

        <FormSheet className="app-panel">
          {/* Basic information */}
          <FormSection title="ข้อมูลพื้นฐาน" icon={BookOpen}>
            <FieldGrid>
              <Field label={renderFieldLabel('ชื่อคลาส', editableFields.basicInfo)} required>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="เช่น Python Basic Sat 14:00"
                  disabled={!editableFields.basicInfo}
                  required
                />
              </Field>

              <Field label="รหัสคลาส" hint={!isEdit ? 'สร้างอัตโนมัติจากสาขาและวิชา' : undefined}>
                <Input
                  id="code"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  placeholder="จะถูกสร้างอัตโนมัติ"
                  readOnly={!isEdit}
                />
              </Field>

              <Field label={renderFieldLabel('สาขา', editableFields.resources)} required>
                {branches.length === 0 ? (
                  renderEmptyPick('ยังไม่มีสาขา', '/branches/new', 'เพิ่มสาขา')
                ) : (
                  <FormSelect
                    value={formData.branchId}
                    onValueChange={(value) => setFormData({ ...formData, branchId: value })}
                    placeholder="เลือกสาขา"
                    disabled={!editableFields.resources}
                    options={branches.map(b => ({ value: b.id, label: b.name }))}
                  />
                )}
              </Field>

              <Field label={renderFieldLabel('วิชา', editableFields.resources)} required>
                {subjects.length === 0 ? (
                  renderEmptyPick('ยังไม่มีวิชา', '/subjects/new', 'เพิ่มวิชา')
                ) : (
                  <SubjectSearchSelect
                    subjects={subjects}
                    value={formData.subjectId}
                    onValueChange={(value) => setFormData({ ...formData, subjectId: value })}
                    disabled={!editableFields.resources}
                    required
                    placeholder="เลือกวิชา"
                  />
                )}
              </Field>

              <Field label={renderFieldLabel('คำอธิบาย', editableFields.basicInfo)} span={2}>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="รายละเอียดเพิ่มเติมของคลาส"
                  rows={3}
                  disabled={!editableFields.basicInfo}
                />
              </Field>
            </FieldGrid>
          </FormSection>

          {/* Schedule */}
          <FormSection title="ตารางเรียน" icon={Calendar}>
            <FieldGrid>
              <Field
                label={renderFieldLabel('วันที่เรียน', editableFields.schedule)}
                required
                hint="เลือกวันที่เรียนก่อน เพื่อให้ระบบกำหนดวันเริ่มเรียนที่ถูกต้อง"
                span={2}
              >
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                  {DAYS_OF_WEEK.map((day) => {
                    const checked = formData.daysOfWeek.includes(day.value);
                    return (
                      <Label
                        key={day.value}
                        htmlFor={`day-${day.value}`}
                        className={cn(
                          'flex h-11 cursor-pointer items-center justify-center rounded-md border px-2 text-base font-medium transition-colors',
                          checked
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-input text-gray-600 hover:bg-gray-50',
                          !editableFields.schedule && 'pointer-events-none opacity-50'
                        )}
                      >
                        <Checkbox
                          id={`day-${day.value}`}
                          checked={checked}
                          onCheckedChange={() => handleDayToggle(day.value)}
                          disabled={!editableFields.schedule}
                          className="sr-only"
                        />
                        {day.short}
                      </Label>
                    );
                  })}
                </div>
              </Field>

              <Field label={renderFieldLabel('เวลา', editableFields.schedule)} required hint={durationHint} span={2}>
                <TimeRangePicker
                  startTime={formData.startTime}
                  endTime={formData.endTime}
                  onStartTimeChange={(v) => setFormData((prev) => ({ ...prev, startTime: v }))}
                  onEndTimeChange={(v) => setFormData((prev) => ({ ...prev, endTime: v }))}
                  disabled={!editableFields.schedule}
                />
              </Field>
            </FieldGrid>

            <FieldGrid cols={3}>
              <Field
                label={renderFieldLabel('วันเริ่มเรียน', editableFields.schedule)}
                required
                hint={formData.daysOfWeek.length > 0
                  ? `เลือกได้เฉพาะ${formData.daysOfWeek.map(d => getDayName(d)).join(', ')}`
                  : undefined}
              >
                <DateRangePicker
                  mode="single"
                  value={formData.startDate}
                  onChange={(date) => {
                    if (!date) {
                      setFormData({ ...formData, startDate: '' });
                      return;
                    }
                    const selectedDate = new Date(date);
                    const selectedDay = selectedDate.getDay();

                    // Check if selected date matches allowed days
                    if (formData.daysOfWeek.length > 0 && !formData.daysOfWeek.includes(selectedDay)) {
                      toast.error(`กรุณาเลือกวัน${formData.daysOfWeek.map(d => getDayName(d)).join(', ')}เท่านั้น`);
                      return;
                    }

                    setFormData({ ...formData, startDate: date });
                  }}
                  disabled={!editableFields.schedule}
                  placeholder="เลือกวันที่"
                />
              </Field>

              <Field label={renderFieldLabel('จำนวนครั้ง', editableFields.schedule)} required>
                <NumberInput
                  id="totalSessions"
                  min={1}
                  suffix="ครั้ง"
                  value={formData.totalSessions}
                  onValueChange={(v) => setFormData({ ...formData, totalSessions: v ?? 1 })}
                  disabled={!editableFields.schedule}
                  required
                />
              </Field>

              <Field label="วันจบ" hint="คำนวณอัตโนมัติ ระบบจะหลบวันหยุดให้">
                <DateRangePicker
                  mode="single"
                  value={formData.endDate}
                  onChange={() => {}}
                  disabled={true}
                  placeholder="คำนวณอัตโนมัติ"
                />
              </Field>
            </FieldGrid>
          </FormSection>

          {/* Teacher + room (+ room availability) */}
          <FormSection title="ครูและห้องเรียน" icon={DoorOpen}>
            <FieldGrid>
              <Field label={renderFieldLabel('ครูผู้สอน', editableFields.resources)} required>
                {formData.branchId && teachers.length === 0 ? (
                  renderEmptyPick('ยังไม่มีครูในสาขานี้', '/teachers/new', 'เพิ่มครู')
                ) : (
                  <FormSelect
                    value={formData.teacherId}
                    onValueChange={(value) => setFormData({ ...formData, teacherId: value })}
                    placeholder={formData.branchId ? "เลือกครู" : "เลือกสาขาก่อน"}
                    disabled={!formData.branchId || !editableFields.resources}
                    options={teachers.map(t => {
                      const label = t.nickname || t.name;
                      return {
                        value: t.id,
                        label,
                        hint: t.nickname && t.name !== t.nickname ? t.name : undefined,
                        icon: <TeacherAvatar name={label} imageUrl={t.profileImage} />,
                      };
                    })}
                  />
                )}
              </Field>

              <Field label={renderFieldLabel('ห้องเรียน', editableFields.resources)} required>
                {formData.branchId && rooms.length === 0 ? (
                  renderEmptyPick('ยังไม่มีห้องในสาขานี้', `/branches/${formData.branchId}/rooms`, 'เพิ่มห้อง')
                ) : (
                  <FormSelect
                    value={formData.roomId}
                    onValueChange={(value) => setFormData({ ...formData, roomId: value })}
                    placeholder={formData.branchId ? "เลือกห้อง" : "เลือกสาขาก่อน"}
                    disabled={!formData.branchId || !editableFields.resources}
                    options={rooms.map(r => ({ value: r.id, label: `${r.name} (จุ ${r.capacity} คน)` }))}
                  />
                )}
              </Field>
            </FieldGrid>

            {/* Room availability status — one line, conflicts as rows */}
            {formData.roomId && editableFields.schedule && (
              checkingAvailability ? (
                <p className="flex items-center gap-2 text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  กำลังตรวจสอบห้องว่าง...
                </p>
              ) : roomAvailability.checked ? (
                roomAvailability.available ? (
                  <p className="flex items-center gap-2 text-green-700">
                    <CheckCircle className="h-4 w-4" />
                    ห้องเรียนว่างในช่วงเวลานี้
                  </p>
                ) : (
                  <div className="space-y-3">
                    <p className="flex items-center gap-2 font-medium text-red-600">
                      <AlertCircle className="h-4 w-4" />
                      ห้องเรียนไม่ว่างในช่วงเวลานี้
                      {roomAvailability.conflicts && roomAvailability.conflicts.length > 0 && ' — ชนกับ:'}
                    </p>
                    {roomAvailability.conflicts && roomAvailability.conflicts.length > 0 && (
                      <DetailRows>
                        {roomAvailability.conflicts.map((conflict, index) => (
                          <DetailRow
                            key={index}
                            dotClassName="bg-red-500"
                            right={<span className="num text-gray-500">{conflict.startTime}-{conflict.endTime} น.</span>}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <Pill tone={conflict.type === 'class' ? 'red' : conflict.type === 'makeup' ? 'amber' : 'blue'} size="sm">
                                {conflict.type === 'class' && 'คลาส'}
                                {conflict.type === 'makeup' && 'Makeup Class'}
                                {conflict.type === 'trial' && 'ทดลองเรียน'}
                              </Pill>
                              <span className="font-medium">{conflict.className}</span>
                              {conflict.classCode && <span className="text-sm text-gray-500">{conflict.classCode}</span>}
                            </div>
                            {conflict.date && (
                              <p className="text-sm text-gray-500">วันที่ {new Date(conflict.date).toLocaleDateString('th-TH')}</p>
                            )}
                          </DetailRow>
                        ))}
                      </DetailRows>
                    )}
                  </div>
                )
              ) : null
            )}
          </FormSection>

          {/* Students & pricing */}
          <FormSection title="จำนวนนักเรียนและราคา" icon={Users}>
            <FieldGrid cols={3}>
              <Field label={renderFieldLabel('นักเรียนขั้นต่ำ', editableFields.capacity)} required>
                <NumberInput
                  id="minStudents"
                  min={1}
                  suffix="คน"
                  value={formData.minStudents}
                  onValueChange={(v) => setFormData({ ...formData, minStudents: v ?? 1 })}
                  disabled={!editableFields.capacity}
                  required
                />
              </Field>

              <Field label={renderFieldLabel('นักเรียนสูงสุด', editableFields.capacity)} required>
                <NumberInput
                  id="maxStudents"
                  min={1}
                  suffix="คน"
                  value={formData.maxStudents}
                  onValueChange={(v) => {
                    const newMax = v ?? 1;
                    // ถ้ามีนักเรียนแล้ว ห้ามลดจำนวนต่ำกว่าจำนวนที่มีอยู่
                    if (isEdit && formData.enrolledCount > 0 && newMax < formData.enrolledCount) {
                      toast.error(`ไม่สามารถลดจำนวนต่ำกว่า ${formData.enrolledCount} (จำนวนนักเรียนปัจจุบัน)`);
                      return;
                    }
                    setFormData({ ...formData, maxStudents: newMax });
                  }}
                  disabled={!editableFields.capacity}
                  required
                />
              </Field>

              {isEdit && (
                <Field label="นักเรียนปัจจุบัน">
                  <NumberInput
                    id="enrolledCount"
                    suffix="คน"
                    value={formData.enrolledCount}
                    onValueChange={() => {}}
                    readOnly
                  />
                </Field>
              )}
            </FieldGrid>

            <FieldGrid>
              <Field
                label={renderFieldLabel('ราคาคลาสทั้งหมด', editableFields.pricing)}
                required
                hint={`${formData.pricing.totalPrice.toLocaleString()} บาท / ${formData.totalSessions} ครั้ง = ครั้งละ ${pricePerSessionLabel} บาท`}
              >
                <CurrencyInput
                  id="totalPrice"
                  value={formData.pricing.totalPrice}
                  onValueChange={(v) => setFormData({
                    ...formData,
                    pricing: { ...formData.pricing, totalPrice: v ?? 0 }
                  })}
                  placeholder="เช่น 15,900"
                  disabled={!editableFields.pricing}
                  required
                />
              </Field>

              <Field label={renderFieldLabel('ค่าอุปกรณ์เพิ่มเติม (ถ้ามี)', editableFields.pricing)}>
                <CurrencyInput
                  id="materialFee"
                  value={formData.pricing.materialFee}
                  onValueChange={(v) => setFormData({
                    ...formData,
                    pricing: { ...formData.pricing, materialFee: v ?? 0 }
                  })}
                  placeholder="0"
                  disabled={!editableFields.pricing}
                />
              </Field>
            </FieldGrid>
          </FormSection>

          {/* Status */}
          <FormSection title="สถานะ" icon={Activity}>
            <FieldGrid>
              <Field
                label={renderFieldLabel('สถานะคลาส', editableFields.status)}
                hint={formData.status === 'draft' && classData?.status === 'draft'
                  ? 'สถานะ "ร่าง" สามารถแก้ไขข้อมูลได้ทุกอย่าง แม้วันเริ่มจะผ่านไปแล้ว'
                  : undefined}
              >
                <FormSelect
                  value={formData.status}
                  onValueChange={(value) => setFormData({ ...formData, status: value as Class['status'] })}
                  disabled={!editableFields.status}
                  options={[
                    { value: 'draft', label: 'ร่าง' },
                    { value: 'published', label: 'เปิดรับสมัคร' },
                    { value: 'started', label: 'กำลังเรียน' },
                    ...(isEdit ? [
                      { value: 'completed', label: 'จบแล้ว' },
                      { value: 'cancelled', label: 'ยกเลิก' },
                    ] : []),
                  ]}
                />
              </Field>

              {/* วันเริ่มผ่านมาแล้วแต่ยังเป็น "เปิดรับสมัคร" → แนะนำให้เปลี่ยนเป็นกำลังเรียน */}
              {formData.status === 'published' && autoStatus === 'started' && (
                <p className="flex items-start gap-2 self-end text-amber-700 sm:pb-2.5">
                  <Info className="h-4 w-4 mt-1 shrink-0" />
                  <span>วันเริ่มต้นผ่านมาแล้ว หากเปิดคลาสจริง ควรเปลี่ยนสถานะเป็น <strong>&quot;กำลังเรียน&quot;</strong></span>
                </p>
              )}
            </FieldGrid>
          </FormSection>
        </FormSheet>

        {/* Save / cancel — sticky so save is always reachable on this long form */}
        <FormActions className="hidden lg:flex">
          <Button asChild variant="outline">
            <Link href="/classes">
              <X className="h-4 w-4 mr-2" />
              ยกเลิก
            </Link>
          </Button>
          <Button
            type="submit"
            disabled={loading || (!roomAvailability.available && editableFields.schedule)}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                กำลังบันทึก...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                {isEdit ? 'บันทึกการแก้ไข' : 'สร้างคลาส'}
              </>
            )}
          </Button>
        </FormActions>
      </div>

      {/* Phone: same two actions, always in reach (outside the space-y box, its margins would beat .app-foot) */}
      <div className="app-foot">
        <Button asChild variant="outline" size="lg" className="px-4">
          <Link href="/classes">ยกเลิก</Link>
        </Button>
        <Button
          type="submit"
          size="lg"
          className="min-w-0 flex-1 px-4"
          disabled={loading || (!roomAvailability.available && editableFields.schedule)}
        >
          {loading ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />}
          {loading ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : 'สร้างคลาส'}
        </Button>
      </div>
    </form>
  );
}
