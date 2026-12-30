'use client';
import { authFetch } from '@/lib/auth-fetch'

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { resizeImageToJpeg } from '@/lib/utils/image';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip } from '@/components/ui/tooltip';
import { DetailPanel, DetailSection, DetailRows, DetailRow } from '@/components/ui/detail-panel';
import { FormActions } from '@/components/ui/form-layout';
import { StudentInfo } from '@/components/ui/person-info';
import { StudentPhotoNudge } from '@/components/students/student-photo-nudge';
import { SubjectBadge } from '@/components/ui/subject-badge';
import { BranchBadge } from '@/components/ui/branch-badge';
import { Pill } from '@/components/ui/pill';
import { TeacherSelect } from '@/components/ui/teacher-select';
import { SegmentedControl, type SegmentOption } from '@/components/ui/segmented-control';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import { allergyText } from '@/lib/allergy';
import { toast } from 'sonner';
import { getClass, getClassSchedule, shiftClassFromSession } from '@/lib/services/classes';
import { getEnrollmentsByClass } from '@/lib/services/enrollments';
import { getTeachersByBranch } from '@/lib/services/teachers';
import { getStudentWithParent } from '@/lib/services/parents';
import { getSubject } from '@/lib/services/subjects';
import { getRoom } from '@/lib/services/rooms';
import { saveAttendanceWithMakeup } from '@/lib/services/attendance';
import { Class, ClassSchedule, Subject, Teacher } from '@/types/models';
import { formatDateWithDay, formatTime } from '@/lib/utils';
import {
  Calendar,
  ChevronRight,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  ClockIcon as ClockIconOutline,
  Save,
  AlertTriangle,
  CheckCheck,
  Loader2,
  ImagePlus,
  X,
  CalendarClock,
  MapPin,
  Users,
  UserCheck,
} from 'lucide-react';

type AttendanceStatus = 'present' | 'absent' | 'late' | 'sick' | 'leave';

// UI order มา/สาย/ขาด/ลา/ป่วย — colours keep their meaning (green came, orange late,
// red absent, blue leave, yellow sick).
const STATUS_OPTIONS: SegmentOption<AttendanceStatus>[] = [
  { value: 'present', label: 'มา', icon: CheckCircle, tone: 'green' },
  { value: 'late', label: 'สาย', icon: ClockIconOutline, tone: 'orange' },
  { value: 'absent', label: 'ขาด', icon: XCircle, tone: 'red' },
  { value: 'leave', label: 'ลา', icon: AlertCircle, tone: 'blue' },
  { value: 'sick', label: 'ป่วย', icon: AlertTriangle, tone: 'yellow' },
];

// dot beside each student row = their current status
const STATUS_DOT: Record<string, string> = {
  present: 'bg-green-500',
  late: 'bg-orange-500',
  absent: 'bg-red-500',
  leave: 'bg-blue-500',
  sick: 'bg-yellow-500',
  '': 'bg-gray-300',
};

// A photo staged locally (resized, not yet uploaded). Uploaded only on save.
interface PendingPhoto {
  id: string;
  blob: Blob;
  previewUrl: string;
}

interface StudentAttendance {
  studentId: string;
  studentName: string;
  studentNickname?: string;
  birthdate?: Date | string | null;
  imageUrl?: string | null;
  allergies?: string | null;
  parentId: string;
  parentName: string;
  status: 'present' | 'absent' | 'late' | 'sick' | 'leave' | '';
  note: string;
  feedback: string;
  photos: string[];          // already-uploaded photo URLs
  pendingPhotos: PendingPhoto[]; // staged in memory, uploaded on save
}

export interface AttendanceCheckerProps {
  classId: string;
  scheduleId: string;
  /** Show the class/session header inside the component (default true) */
  showHeader?: boolean;
  /** Called after a successful save */
  onSaved?: (result: { makeupCreated: number; makeupCancelled: number; limitExceeded: string[] }) => void;
  /** Cancel / back action */
  onCancel?: () => void;
  cancelLabel?: string;
}

export function AttendanceChecker({
  classId,
  scheduleId,
  showHeader = true,
  onSaved,
  onCancel,
  cancelLabel = 'ยกเลิก',
}: AttendanceCheckerProps) {
  const { user } = useAuth();
  const isPhone = useIsAppShell();
  const [sessionOpen, setSessionOpen] = useState(false); // phone: teacher / shift sheet

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [classData, setClassData] = useState<Class | null>(null);
  const [schedule, setSchedule] = useState<ClassSchedule | null>(null);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [roomName, setRoomName] = useState<string>('');
  const [actualTeacherId, setActualTeacherId] = useState<string>('');
  const [attendance, setAttendance] = useState<StudentAttendance[]>([]);
  const [initialAttendance, setInitialAttendance] = useState<Record<string, string>>({});
  const [globalNote, setGlobalNote] = useState('');
  const [hasChanges, setHasChanges] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [shifting, setShifting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadData = async () => {
      try {
        setLoading(true);
        setNotFound(false);
        const [cls, sched, enrollments] = await Promise.all([
          getClass(classId),
          getClassSchedule(classId, scheduleId),
          getEnrollmentsByClass(classId),
        ]);

        if (!cls || !sched) {
          if (!cancelled) setNotFound(true);
          return;
        }
        if (cancelled) return;

        setClassData(cls);
        setSchedule(sched);
        setActualTeacherId(sched.actualTeacherId || cls.teacherId);

        // header info (subject chip, room) loads alongside the teachers — best-effort
        const [branchTeachers, subj, room] = await Promise.all([
          getTeachersByBranch(cls.branchId),
          getSubject(cls.subjectId).catch(() => null),
          getRoom(cls.branchId, cls.roomId).catch(() => null),
        ]);
        if (cancelled) return;
        setTeachers(branchTeachers);
        setSubject(subj);
        setRoomName(room?.name || '');

        const enrolledStudentIds = [...new Set(
          enrollments.filter(e => e.status === 'active' || e.status === 'completed').map(e => e.studentId)
        )];

        const studentsWithDetails = await Promise.all(
          enrolledStudentIds.map(async (studentId) => {
            const studentData = await getStudentWithParent(studentId);
            if (!studentData) return null;
            const existing = sched.attendance?.find(att => att.studentId === studentId);
            return {
              studentId,
              studentName: studentData.name,
              studentNickname: studentData.nickname,
              birthdate: studentData.birthdate,
              imageUrl: studentData.profileImage,
              allergies: studentData.allergies,
              parentId: studentData.parentId,
              parentName: studentData.parentName,
              status: existing?.status || '',
              note: existing?.note || '',
              feedback: existing?.feedback || '',
              photos: existing?.photos || [],
              pendingPhotos: [],
            } as StudentAttendance;
          })
        );
        if (cancelled) return;

        const validStudents = (studentsWithDetails.filter(Boolean) as StudentAttendance[]).sort(
          (a, b) => (a.studentNickname?.localeCompare(b.studentNickname || '') || a.studentName.localeCompare(b.studentName))
        );
        setAttendance(validStudents);

        const initialMap: Record<string, string> = {};
        validStudents.forEach(s => { if (s.status) initialMap[s.studentId] = s.status; });
        setInitialAttendance(initialMap);
        setIsEditMode(Object.keys(initialMap).length > 0);
        if (sched.note) setGlobalNote(sched.note);
      } catch (error) {
        console.error('Error loading attendance data:', error);
        if (!cancelled) {
          toast.error('เกิดข้อผิดพลาดในการโหลดข้อมูล');
          setNotFound(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadData();
    return () => { cancelled = true; };
  }, [classId, scheduleId]);

  const handleAttendanceChange = (studentId: string, status: StudentAttendance['status']) => {
    setAttendance(prev => prev.map(att => (att.studentId === studentId ? { ...att, status } : att)));
    setHasChanges(true);
  };
  const handleNoteChange = (studentId: string, note: string) => {
    setAttendance(prev => prev.map(att => (att.studentId === studentId ? { ...att, note } : att)));
    setHasChanges(true);
  };
  const handleFeedbackChange = (studentId: string, feedback: string) => {
    setAttendance(prev => prev.map(att => (att.studentId === studentId ? { ...att, feedback } : att)));
    setHasChanges(true);
  };
  const handleMarkAllPresent = () => {
    setAttendance(prev => prev.map(att => ({ ...att, status: 'present' })));
    setHasChanges(true);
  };

  // Cancel this whole session and shift the remaining sessions ~1 week later
  // (no makeup — the class is bumped, not made up). Conflicts are reported for an
  // admin to resolve. Reuses the same rebooking as admin's "พักทั้งคลาส".
  const handleShiftClass = async () => {
    if (!schedule || !classData) return;
    setShifting(true);
    try {
      const res = await shiftClassFromSession(
        classId,
        (schedule.sessionDate instanceof Date
          ? schedule.sessionDate
          : new Date(schedule.sessionDate)
        ).toLocaleDateString('en-CA'), // local YYYY-MM-DD
        'ลายกคลาสจากหน้าเช็คชื่อ',
        user?.uid || ''
      );
      setShiftOpen(false);
      const msg = `ลายกคลาสเรียบร้อย — เลื่อนคาบที่เหลือออกไป (${res.created} คาบ)`;
      if (res.conflicts > 0) {
        toast.warning(`${msg} · มี ${res.conflicts} คาบที่ชนห้อง/ครู กรุณาแจ้งแอดมินจัดตาราง`);
      } else {
        toast.success(msg);
      }
      onSaved?.({ makeupCreated: 0, makeupCancelled: 0, limitExceeded: [] });
    } catch (error: any) {
      console.error('Error shifting class:', error);
      toast.error(error?.message || 'ไม่สามารถลายกคลาสได้');
    } finally {
      setShifting(false);
    }
  };

  // Track every object URL we create so we can revoke them on unmount
  const previewUrlsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => { urls.forEach(u => URL.revokeObjectURL(u)); };
  }, []);

  // Add a photo: resize client-side and stage in memory only (NOT uploaded yet).
  // Only 1 photo per student — the actual upload happens on save (confirm).
  const handleAddPhoto = async (studentId: string, files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('กรุณาเลือกไฟล์รูปภาพ'); return; }
    try {
      const blob = await resizeImageToJpeg(file);
      const previewUrl = URL.createObjectURL(blob);
      previewUrlsRef.current.add(previewUrl);
      const staged: PendingPhoto = { id: crypto.randomUUID(), blob, previewUrl };
      setAttendance(prev => prev.map(att =>
        att.studentId === studentId ? { ...att, pendingPhotos: [staged] } : att
      ));
      setHasChanges(true);
    } catch (e) {
      console.error('resize failed', e);
      toast.error('ย่อรูปไม่สำเร็จ (ไฟล์อาจไม่ใช่รูปภาพ)');
    }
  };

  const handleRemovePending = (studentId: string, pendingId: string) => {
    setAttendance(prev => prev.map(att => {
      if (att.studentId !== studentId) return att;
      const target = att.pendingPhotos.find(p => p.id === pendingId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return { ...att, pendingPhotos: att.pendingPhotos.filter(p => p.id !== pendingId) };
    }));
    setHasChanges(true);
  };

  const handleRemovePhoto = (studentId: string, url: string) => {
    setAttendance(prev => prev.map(att =>
      att.studentId === studentId
        ? { ...att, photos: att.photos.filter(p => p !== url) }
        : att
    ));
    setHasChanges(true);
  };

  // Upload one staged photo to storage, return its public URL
  const uploadPhoto = async (blob: Blob): Promise<string> => {
    const fd = new FormData();
    fd.append('file', new File([blob], 'feedback.jpg', { type: 'image/jpeg' }));
    fd.append('bucket', 'attendance-photos');
    const res = await authFetch('/api/upload', { method: 'POST', body: fd });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'อัพโหลดรูปไม่สำเร็จ');
    return json.url as string;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Upload all staged photos now (on confirm), then attach their URLs.
      const recordsWithPhotos = await Promise.all(
        attendance.map(async (a) => {
          let photos = a.photos;
          if (a.pendingPhotos.length > 0) {
            const uploaded = await Promise.all(a.pendingPhotos.map(p => uploadPhoto(p.blob)));
            photos = [...a.photos, ...uploaded];
          }
          return {
            studentId: a.studentId,
            studentName: a.studentNickname || a.studentName,
            status: a.status,
            note: a.note,
            feedback: a.feedback,
            photos,
          };
        })
      );

      const res = await saveAttendanceWithMakeup({
        classId,
        scheduleId,
        records: recordsWithPhotos,
        initialStatuses: initialAttendance,
        checkedBy: user?.uid || '',
        actualTeacherId,
        globalNote,
        sessionNumber: schedule?.sessionNumber,
        sessionDate: schedule?.sessionDate,
      });

      const parts: string[] = [];
      if (res.makeupCancelled > 0) parts.push(`ยกเลิก Makeup ${res.makeupCancelled} คน`);
      if (res.makeupCreated > 0) parts.push(`สร้าง Makeup ${res.makeupCreated} คน`);
      if (res.limitExceeded.length > 0) parts.push(`เกินสิทธิ์ปกติ (สร้างให้แล้ว): ${res.limitExceeded.join(', ')}`);
      toast.success(parts.length ? `บันทึกการเช็คชื่อเรียบร้อยแล้ว (${parts.join(' / ')})` : 'บันทึกการเช็คชื่อเรียบร้อยแล้ว');
      onSaved?.(res);
    } catch (error: any) {
      console.error('Error saving attendance:', error);
      toast.error(error?.message || 'เกิดข้อผิดพลาดในการบันทึก');
    } finally {
      setSaving(false);
    }
  };

  const stats = (() => {
    const checked = attendance.filter(a => a.status !== '');
    return {
      total: attendance.length,
      checked: checked.length,
      present: checked.filter(a => a.status === 'present').length,
      absent: checked.filter(a => a.status === 'absent').length,
      late: checked.filter(a => a.status === 'late').length,
      sick: checked.filter(a => a.status === 'sick').length,
      leave: checked.filter(a => a.status === 'leave').length,
    };
  })();

  if (loading) {
    return (
      <div className="check-root flex items-center justify-center py-16 text-gray-400">
        <Loader2 className="h-6 w-6 animate-spin mr-2" /> กำลังโหลดข้อมูล...
      </div>
    );
  }
  if (notFound || !classData || !schedule) {
    return <div className="py-12 text-center text-gray-500">ไม่พบข้อมูลคาบเรียน</div>;
  }

  const isSubstitute = actualTeacherId !== classData.teacherId;
  const absentCount = stats.absent + stats.sick + stats.leave;
  const saveBlocked = !isEditMode && stats.checked < stats.total;

  // Pieces shared by the desktop rows and the phone cards
  const teacherSelect = (
    <TeacherSelect
      value={actualTeacherId}
      onValueChange={(value) => { setActualTeacherId(value); setHasChanges(true); }}
      teachers={teachers}
      extraOptionHint={{ id: classData.teacherId, hint: 'ครูประจำ' }}
      className="w-full sm:w-64"
    />
  );
  const photoNudge = (student: StudentAttendance) => (
    <StudentPhotoNudge
      studentId={student.studentId}
      photo={student.imageUrl}
      name={student.studentName}
      nickname={student.studentNickname}
      onChange={(path) => setAttendance((prev) => prev.map((x) => x.studentId === student.studentId ? { ...x, imageUrl: path } : x))}
    />
  );
  const statusControl = (student: StudentAttendance) => (
    <SegmentedControl
      value={student.status}
      onChange={(v) => handleAttendanceChange(student.studentId, v)}
      options={STATUS_OPTIONS}
      ariaLabel={`สถานะของ ${student.studentNickname || student.studentName}`}
      className="check-status shrink-0"
    />
  );
  const studentEntry = (student: StudentAttendance) => {
    const needsMakeup = student.status === 'absent' || student.status === 'sick' || student.status === 'leave';
    const attended = student.status === 'present' || student.status === 'late';
    return (
      <>
        {needsMakeup && (
          <p className="flex items-center gap-1.5 text-sm text-blue-600 dark:text-blue-400">
            <AlertCircle className="h-4 w-4 shrink-0" /> จะสร้าง Makeup อัตโนมัติเมื่อบันทึก
          </p>
        )}

        {student.status !== 'present' && student.status !== '' && (
          <Textarea
            placeholder="หมายเหตุ..."
            value={student.note}
            onChange={(e) => handleNoteChange(student.studentId, e.target.value)}
            className="check-text min-h-16 text-base"
          />
        )}

        {attended && (
          <div className="grid grid-cols-[1fr_auto] items-start gap-2">
            <Textarea
              placeholder="Feedback ถึงผู้ปกครอง (ไม่บังคับ)..."
              value={student.feedback}
              onChange={(e) => handleFeedbackChange(student.studentId, e.target.value)}
              className="check-text min-h-20 w-full text-base"
            />

            {/* Photo: max 1 per student (uploaded or staged) */}
            <div className="flex items-center gap-2">
              {student.photos.map((url) => (
                <div key={url} className="relative h-20 w-20 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="feedback" className="h-20 w-20 rounded-md border object-cover" />
                  <Tooltip label="ลบรูป">
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(student.studentId, url)}
                      className="press-flat absolute -right-2 -top-2 rounded-full bg-red-500 p-1 text-white shadow"
                      aria-label="ลบรูป"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </Tooltip>
                </div>
              ))}

              {student.pendingPhotos.map((p) => (
                <div key={p.id} className="relative h-20 w-20 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.previewUrl} alt="รอบันทึก" className="h-20 w-20 rounded-md border border-dashed border-orange-300 object-cover" />
                  <span className="absolute inset-x-0 bottom-0 rounded-b-md bg-orange-500/85 text-center text-sm leading-tight text-white">รอบันทึก</span>
                  <Tooltip label="ลบรูป">
                    <button
                      type="button"
                      onClick={() => handleRemovePending(student.studentId, p.id)}
                      className="press-flat absolute -right-2 -top-2 rounded-full bg-red-500 p-1 text-white shadow"
                      aria-label="ลบรูป"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </Tooltip>
                </div>
              ))}

              {student.photos.length + student.pendingPhotos.length === 0 && (
                <label aria-label="เพิ่มรูป" className={isPhone ? 'check-photo-add' : 'flex h-20 w-20 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-gray-300 text-gray-400 transition-colors hover:border-orange-400 hover:text-orange-500'}>
                  <ImagePlus className="h-5 w-5" />
                  {!isPhone && <span className="text-sm">เพิ่มรูป</span>}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => { handleAddPhoto(student.studentId, e.target.files); e.target.value = ''; }}
                  />
                </label>
              )}
            </div>
          </div>
        )}
      </>
    );
  };
  const currentTeacher = teachers.find((t) => t.id === actualTeacherId);
  const currentTeacherName = currentTeacher?.nickname || currentTeacher?.name || 'ยังไม่ระบุ';

  return (
    <div className="check-root">
      {isPhone ? (
        <div className="space-y-3">
          {showHeader && <h2 className="truncate text-lg font-bold">{classData.name}</h2>}

          {/* Session: tap = change teacher / shift the class */}
          <button type="button" onClick={() => setSessionOpen(true)} className="soft-card check-session m-pressable press-flat">
            <span className="min-w-0 flex-1 space-y-1">
              <span className="flex flex-wrap items-center gap-1.5">
                {subject && <SubjectBadge name={subject.name} color={subject.color} size="sm" />}
                <span className="num font-semibold">
                  ครั้งที่ {schedule.sessionNumber}{classData.totalSessions ? `/${classData.totalSessions}` : ''}
                </span>
                {isSubstitute && <Pill tone="amber" size="sm">สอนแทน</Pill>}
                <BranchBadge branchId={classData.branchId} size="sm" />
              </span>
              <span className="block text-muted-foreground">
                {formatDateWithDay(schedule.sessionDate)} · {formatTime(classData.startTime)} - {formatTime(classData.endTime)}
              </span>
              <span className="block truncate text-muted-foreground">
                {[`ครูผู้สอน: ${currentTeacherName}`, roomName].filter(Boolean).join(' · ')}
              </span>
            </span>
            <ChevronRight className="soft-row-chevron" />
          </button>

          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">เช็คแล้ว <span className="num">{stats.checked}</span> จาก <span className="num">{stats.total}</span> คน</p>
              <p className="num text-sm text-muted-foreground">มา {stats.present} · สาย {stats.late} · ขาด/ลา/ป่วย {absentCount}</p>
            </div>
            {attendance.length > 0 && (
              <button type="button" onClick={handleMarkAllPresent} className="tone-btn m-pressable gap-1.5" data-tone="green">
                <CheckCheck className="h-5 w-5" />มาครบทุกคน
              </button>
            )}
          </div>

          <div className="check-kids">
            {attendance.length === 0 && <p className="soft-card soft-card-note">ยังไม่มีนักเรียนลงทะเบียน</p>}
            {attendance.map((student) => {
              const allergy = allergyText(student.allergies);
              return (
                <article key={student.studentId} className="soft-card check-kid">
                  <div>
                    <StudentInfo
                      student={{ name: student.studentName, nickname: student.studentNickname, birthdate: student.birthdate, imageUrl: student.imageUrl }}
                      show={['nickname', 'age']}
                      size="lg"
                      nicknameFirst
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      {allergy && (
                        <Pill tone="red" size="sm" className="max-w-full">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" /><span className="truncate">แพ้ {allergy.replace(/^แพ้\s*/, '')}</span>
                        </Pill>
                      )}
                      {!student.imageUrl && photoNudge(student)}
                      <Link href={`/parents/${student.parentId}`} className="min-w-0 truncate text-sm text-blue-600 dark:text-blue-400">
                        ผู้ปกครอง: {student.parentName}
                      </Link>
                    </div>
                  </div>
                  {statusControl(student)}
                  {studentEntry(student)}
                </article>
              );
            })}
          </div>

          <Dialog open={sessionOpen} onOpenChange={setSessionOpen}>
            <DialogContent>
              <DialogHeader><DialogTitle>จัดการคาบนี้</DialogTitle></DialogHeader>
              <div className="space-y-2">
                <p className="font-medium">ครูผู้สอน</p>
                {teacherSelect}
                <p className="text-sm text-muted-foreground">ครูที่เปลี่ยนจะบันทึกพร้อมการเช็คชื่อ</p>
              </div>
              <Button onClick={() => setSessionOpen(false)}>เสร็จ</Button>
              <div className="space-y-2 border-t pt-4">
                <button type="button" onClick={() => setShiftOpen(true)} className="tone-btn m-pressable w-full gap-2" data-tone="yellow">
                  <CalendarClock className="h-5 w-5" />ลายกคลาส
                </button>
                <p className="text-sm text-muted-foreground">ยกเลิกคาบนี้ทั้งคลาส แล้วเลื่อนคาบที่เหลือออกไป</p>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      ) : (
      <DetailPanel>
        {/* Session header: class · subject · date/time · room · teacher */}
        <DetailSection className="space-y-3">
          {showHeader && (
            <h2 className="text-xl font-bold tracking-tight">{classData.name}</h2>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-base text-gray-600 dark:text-gray-300">
            {subject && <SubjectBadge name={subject.name} color={subject.color} size="sm" />}
            <span className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 shrink-0 text-gray-400" />
              ครั้งที่ {schedule.sessionNumber}
              {classData.totalSessions ? `/${classData.totalSessions}` : ''}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="h-4 w-4 shrink-0 text-gray-400" />
              {formatDateWithDay(schedule.sessionDate)} · {formatTime(classData.startTime)} - {formatTime(classData.endTime)}
            </span>
            {roomName && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0 text-gray-400" />
                {roomName}
              </span>
            )}
            <BranchBadge branchId={classData.branchId} size="sm" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 font-medium text-gray-700 dark:text-gray-200">
              <UserCheck className="h-4 w-4 text-gray-400" /> ครูผู้สอน
            </span>
            {teacherSelect}
            {isSubstitute && <Pill tone="amber" size="sm">สอนแทน</Pill>}
          </div>
        </DetailSection>

        {/* Students */}
        <DetailSection
          title={`รายชื่อนักเรียน (${attendance.length} คน)`}
          icon={Users}
        >
          {/* own wrapping row (not DetailSection action) so the buttons drop under on a phone */}
          <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={handleMarkAllPresent} disabled={attendance.length === 0}>
                <CheckCheck className="h-4 w-4" /> มาทั้งหมด
              </Button>
              <Tooltip label="ยกเลิกคาบนี้ทั้งคลาส แล้วเลื่อนคาบที่เหลือออกไป">
                <Button
                  variant="outline"
                  onClick={() => setShiftOpen(true)}
                  className="border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/40"
                >
                  <CalendarClock className="h-4 w-4" /> ลายกคลาส
                </Button>
              </Tooltip>
            </div>
          {attendance.length === 0 ? (
            <p className="py-6 text-center text-gray-500">ยังไม่มีนักเรียนลงทะเบียน</p>
          ) : (
            <DetailRows>
              {attendance.map((student) => {
                return (
                  <DetailRow key={student.studentId} dotClassName={STATUS_DOT[student.status]}>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <div className="min-w-0">
                        <StudentInfo
                          student={{
                            name: student.studentName,
                            nickname: student.studentNickname,
                            birthdate: student.birthdate,
                            imageUrl: student.imageUrl,
                          }}
                          show={['nickname', 'age']}
                        />
                        {!student.imageUrl && (
                          <div className="ml-10 mt-1">
                            {photoNudge(student)}
                          </div>
                        )}
                        <Link
                          href={`/parents/${student.parentId}`}
                          className="ml-10 block truncate text-sm text-blue-600 hover:underline dark:text-blue-400"
                        >
                          ผู้ปกครอง: {student.parentName}
                        </Link>
                      </div>
                      {statusControl(student)}
                    </div>

                    {studentEntry(student)}
                  </DetailRow>
                );
              })}
            </DetailRows>
          )}
        </DetailSection>
      </DetailPanel>
      )}

      {/* Summary + save — sticks to the bottom of the scroll area (page or dialog) */}
      <FormActions className="check-foot mt-3">
        {/* phone: the counts are above the list, and the sheet / top bar already closes */}
        <div className="mr-auto hidden flex-wrap items-center gap-1.5 lg:flex">
          <Pill tone="gray" size="sm">เช็คแล้ว <span className="num">{stats.checked}/{stats.total}</span></Pill>
          <Pill tone="green" size="sm">มา <span className="num">{stats.present}</span></Pill>
          <Pill tone="orange" size="sm">สาย <span className="num">{stats.late}</span></Pill>
          <Pill tone="red" size="sm">ขาด/ลา/ป่วย <span className="num">{absentCount}</span></Pill>
        </div>
        {onCancel && (
          <Button variant="outline" onClick={onCancel} disabled={saving} className="hidden lg:inline-flex">
            {cancelLabel}
          </Button>
        )}
        <Button onClick={handleSave} disabled={saving || !hasChanges || saveBlocked} className="h-12 flex-1 lg:h-11 lg:flex-none">
          {saving ? (
            <><Loader2 className="h-4 w-4 animate-spin" />กำลังบันทึก...</>
          ) : saveBlocked ? (
            <><AlertCircle className="h-4 w-4" />เช็คให้ครบ ({stats.checked}/{stats.total})</>
          ) : (
            <><Save className="h-4 w-4" />{isEditMode ? 'บันทึกการแก้ไข' : 'บันทึกการเช็คชื่อ'}</>
          )}
        </Button>
      </FormActions>

      <AlertDialog open={shiftOpen} onOpenChange={setShiftOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ลายกคลาส (ยกคลาสทั้งคาบ)</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-base">
                <p>
                  ยกเลิกคาบเรียนวันนี้ แล้วเลื่อนคาบที่เหลือทั้งหมดออกไป (ประมาณ 1 สัปดาห์)
                  วันสิ้นสุดคอร์สจะขยับตาม
                </p>
                <p className="text-muted-foreground">
                  • ไม่มีการสร้าง Makeup (ทั้งคลาสเลื่อน ไม่ใช่ลารายคน)<br />
                  • ถ้าคาบที่เลื่อนไปชนห้อง/ครูที่มีคลาสอื่นอยู่ ระบบจะเตือน — ให้แอดมินเข้าไปจัดตาราง/ย้ายห้อง-ครูภายหลัง
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={shifting}>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleShiftClass(); }}
              disabled={shifting}
              className="bg-amber-600 hover:bg-amber-700"
            >
              {shifting ? (
                <><Loader2 className="h-4 w-4 animate-spin" />กำลังเลื่อน...</>
              ) : (
                <><CalendarClock className="h-4 w-4" />ยืนยันลายกคลาส</>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
