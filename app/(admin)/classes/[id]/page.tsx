'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Class, Branch, Subject, Teacher, Room, ClassSchedule } from '@/types/models';
import { getClass, getClassSchedules, updateClass, deleteClass, fixEnrolledCount, getEndClassPreview, endClassNow, undoShiftClassFromSession } from '@/lib/services/classes';
import { getEnrollmentsByClass, pauseEnrollment, resumeEnrollment } from '@/lib/services/enrollments';
import { getStudentWithParent } from '@/lib/services/parents';
import { useAuth } from '@/hooks/useAuth';
import { getBranch } from '@/lib/services/branches';
import { getSubject } from '@/lib/services/subjects';
import { getTeacher } from '@/lib/services/teachers';
import { getRoom } from '@/lib/services/rooms';
import { Student } from '@/types/models';
import { Section } from '@/components/ui/section';
import { Button } from '@/components/ui/button';
import { Pill, type PillTone } from '@/components/ui/pill';
import { SubjectBadge } from '@/components/ui/subject-badge';
import { PageHeader } from '@/components/ui/page-header';
import { DetailPanel, DetailSection } from '@/components/ui/detail-panel';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { Tooltip } from '@/components/ui/tooltip';
import { Progress } from '@/components/ui/progress';
import { TeacherBadge } from '@/components/ui/teacher-badge';
import {
  Edit,
  Trash2,
  Calendar,
  Users,
  AlertCircle,
  History,
  CheckCircle,
  Loader2,
  ArrowLeftRight,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  TrendingUp,
  CreditCard,
  CalendarClock,
  Undo2,
  Info,
  FileText,
  Award,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ChangeResourceDialog } from '@/components/classes/change-resource-dialog';
import { PauseClassDialog } from '@/components/classes/pause-class-dialog';
import { ResumeClassDialog } from '@/components/classes/resume-class-dialog';
import { AttendanceDialog } from '@/components/attendance/attendance-dialog';
import { ClassPrintMenu, type ClassPrintDoc } from '@/components/classes/class-print-menu';
import { ClassDetailPhone } from '@/components/classes/class-detail-phone';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import { usePageRefresh } from '@/hooks/usePageRefresh';
import { cn, formatDate, formatCurrency, getDayName } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import RescheduleHistoryDialog from '@/components/classes/reschedule-history-dialog';
import { SectionLoading } from '@/components/ui/loading';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { RowActions, RowAction } from '@/components/ui/row-actions';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { BranchBadge } from '@/components/ui/branch-badge';

const statusTones: Record<string, PillTone> = {
  'draft': 'gray',
  'published': 'blue',
  'started': 'green',
  'completed': 'gray',
  'cancelled': 'red',
};

const statusLabels = {
  'draft': 'ร่าง',
  'published': 'เปิดรับสมัคร',
  'started': 'กำลังเรียน',
  'completed': 'จบแล้ว',
  'cancelled': 'ยกเลิก',
};

/** One label + value in the class facts grid. `onHead` = the phone already shows it at the top of the page. */
function Fact({ label, onHead, children }: { label: string; onHead?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn('min-w-0', onHead && 'max-lg:hidden')}>
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}

export default function ClassDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { isSuperAdmin, isBranchAdmin, adminUser } = useAuth();
  const classId = params.id as string;

  const [classData, setClassData] = useState<Class | null>(null);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [schedules, setSchedules] = useState<ClassSchedule[]>([]);
  const isPhone = useIsAppShell();
  const [printDoc, setPrintDoc] = useState<ClassPrintDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [changeResourceOpen, setChangeResourceOpen] = useState(false);
  const [pauseClassOpen, setPauseClassOpen] = useState(false);
  const [resumeClassOpen, setResumeClassOpen] = useState(false);
  const [deleteClassOpen, setDeleteClassOpen] = useState(false);
  const [cancelClassOpen, setCancelClassOpen] = useState(false);
  const [attendanceScheduleId, setAttendanceScheduleId] = useState<string | null>(null);
  const [showRescheduleHistory, setShowRescheduleHistory] = useState(false);
  const [undoShiftOpen, setUndoShiftOpen] = useState(false);
  const [undoingShift, setUndoingShift] = useState(false);
  const [endClassDialogOpen, setEndClassDialogOpen] = useState(false);
  const [endClassPreview, setEndClassPreview] = useState<{
    lastSessionDate: string | null;
    completedSessions: number;
    futureSessions: number;
    totalSessions: number;
  } | null>(null);
  const [endingClass, setEndingClass] = useState(false);
  const [enrolledStudents, setEnrolledStudents] = useState<(Student & {
    enrollmentId: string;
    enrollmentStatus: 'active' | 'completed' | 'dropped' | 'transferred' | 'paused';
    parentName: string;
    parentPhone: string;
    paymentStatus: 'pending' | 'partial' | 'paid';
    paidAmount: number;
    finalPrice: number;
  })[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  // Pause/resume a student's enrollment (temporary freeze → makeup credits)
  const [pauseTarget, setPauseTarget] = useState<{ enrollmentId: string; studentName: string } | null>(null);
  const [pauseFrom, setPauseFrom] = useState<string>('');
  const [pauseReason, setPauseReason] = useState<string>('');
  const [pauseBusy, setPauseBusy] = useState(false);
  const [resumingId, setResumingId] = useState<string | null>(null);

  useEffect(() => {
    if (classId) {
      loadClassDetails();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  // a pull never writes: the seat-count repair stays with page actions
  usePageRefresh(() => loadClassDetails(false));

  const loadClassDetails = async (repairCount = true) => {
    try {
      const classInfo = await getClass(classId);
      if (!classInfo) {
        toast.error('ไม่พบข้อมูลคลาส');
        router.push('/classes');
        return;
      }
      
      setClassData(classInfo);
      
      // Load related data
      const [branchData, subjectData, teacherData, roomData, schedulesData] = await Promise.all([
        getBranch(classInfo.branchId),
        getSubject(classInfo.subjectId),
        getTeacher(classInfo.teacherId),
        getRoom(classInfo.branchId, classInfo.roomId),
        getClassSchedules(classId)
      ]);
      
      setBranch(branchData);
      setSubject(subjectData);
      setTeacher(teacherData);
      setRoom(roomData);
      setSchedules(schedulesData);

      // Load enrolled students (non-blocking)
      loadEnrolledStudents(repairCount);
    } catch (error) {
      console.error('Error loading class details:', error);
      toast.error('ไม่สามารถโหลดข้อมูลได้');
    } finally {
      setLoading(false);
    }
  };

  const loadEnrolledStudents = async (repairCount = true) => {
    setLoadingStudents(true);
    try {
      const enrollments = await getEnrollmentsByClass(classId);
      const studentsWithPayment = await Promise.all(
        enrollments.map(async (enrollment) => {
          const student = await getStudentWithParent(enrollment.studentId);
          if (!student) return null;
          return {
            ...student,
            enrollmentId: enrollment.id,
            enrollmentStatus: enrollment.status,
            paymentStatus: enrollment.payment.status,
            paidAmount: enrollment.payment.paidAmount,
            finalPrice: enrollment.pricing.finalPrice,
          };
        })
      );
      const filtered = studentsWithPayment.filter(Boolean) as (Student & { enrollmentId: string; enrollmentStatus: 'active' | 'completed' | 'dropped' | 'transferred' | 'paused'; parentName: string; parentPhone: string; paymentStatus: 'pending' | 'partial' | 'paid'; paidAmount: number; finalPrice: number })[];
      setEnrolledStudents(filtered);

      // Auto-fix enrolled_count if it drifted from actual enrollment count
      if (repairCount && classData && filtered.length !== classData.enrolledCount) {
        console.warn(`[ClassDetail] enrolled_count mismatch: cached=${classData.enrolledCount}, actual=${filtered.length}. Auto-fixing.`);
        await fixEnrolledCount(classId, filtered.length);
        setClassData(prev => prev ? { ...prev, enrolledCount: filtered.length } : prev);
      }
    } catch (error) {
      console.error('Error loading enrolled students:', error);
    } finally {
      setLoadingStudents(false);
    }
  };

  // Open the pause dialog for a student (default pause-from = today).
  const openPauseDialog = (enrollmentId: string, studentName: string) => {
    setPauseTarget({ enrollmentId, studentName });
    setPauseFrom(new Date().toISOString().split('T')[0]);
    setPauseReason('พักเรียนชั่วคราว');
  };

  const handlePause = async () => {
    if (!pauseTarget || !pauseFrom) return;
    setPauseBusy(true);
    try {
      const { makeupsCreated } = await pauseEnrollment(
        pauseTarget.enrollmentId,
        new Date(pauseFrom),
        pauseReason.trim() || 'พักเรียนชั่วคราว',
        adminUser?.id || 'system'
      );
      toast.success(`พักเรียน ${pauseTarget.studentName} แล้ว — สร้างคาบชดเชย ${makeupsCreated} ครั้ง`);
      setPauseTarget(null);
      loadEnrolledStudents();
    } catch (error: any) {
      console.error('Error pausing enrollment:', error);
      toast.error(error?.message || 'พักเรียนไม่สำเร็จ');
    } finally {
      setPauseBusy(false);
    }
  };

  const handleResume = async (enrollmentId: string, studentName: string) => {
    setResumingId(enrollmentId);
    try {
      await resumeEnrollment(enrollmentId);
      toast.success(`${studentName} กลับมาเรียนแล้ว`);
      loadEnrolledStudents();
    } catch (error: any) {
      console.error('Error resuming enrollment:', error);
      toast.error(error?.message || 'กลับมาเรียนไม่สำเร็จ');
    } finally {
      setResumingId(null);
    }
  };

  const handleDelete = async () => {
    if (!classData) return;
    
    setDeleting(true);
    try {
      await deleteClass(classId);
      toast.success('ลบคลาสเรียบร้อยแล้ว');
      router.push('/classes');
    } catch (error: any) {
      console.error('Error deleting class:', error);
      if (error.message === 'Cannot delete class with enrolled students') {
        toast.error('ไม่สามารถลบคลาสที่มีนักเรียนลงทะเบียนแล้ว');
      } else {
        toast.error('ไม่สามารถลบคลาสได้');
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleCancel = async () => {
    if (!classData) return;

    setDeleting(true);
    try {
      await updateClass(classId, { status: 'cancelled' });
      toast.success('ยกเลิกคลาสเรียบร้อยแล้ว');
      router.push('/classes');
    } catch (error) {
      console.error('Error cancelling class:', error);
      toast.error('ไม่สามารถยกเลิกคลาสได้');
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenEndClassDialog = async () => {
    try {
      const preview = await getEndClassPreview(classId);
      setEndClassPreview(preview);
      setEndClassDialogOpen(true);
    } catch (error) {
      console.error('Error loading end class preview:', error);
      toast.error('ไม่สามารถโหลดข้อมูลได้');
    }
  };

  const handleEndClass = async () => {
    setEndingClass(true);
    try {
      const result = await endClassNow(classId);
      toast.success(`จบคลาสเรียบร้อย! วันจบใหม่: ${formatDate(new Date(result.newEndDate), 'long')}`);
      setEndClassDialogOpen(false);
      await loadClassDetails();
    } catch (error) {
      console.error('Error ending class:', error);
      toast.error('ไม่สามารถจบคลาสได้');
    } finally {
      setEndingClass(false);
    }
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!classData || !branch || !subject || !teacher || !room) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลคลาส</p>
        <Link href="/classes" className="text-red-500 hover:text-red-600 mt-4 inline-block">
          กลับไปหน้ารายการคลาส
        </Link>
      </div>
    );
  }

  // Admins can always reach the edit form — it controls field-level permissions
  // itself (getEditableFields), so a 'started' class still lets them edit the
  // allowed fields. For others, only draft/published are editable.
  const canEditAll = isSuperAdmin() || isBranchAdmin();
  const isEditable = canEditAll || classData.status === 'draft' || classData.status === 'published';
  // Allow deletion for cancelled classes and classes with 0 or negative enrolled count
  const isDeletable = classData.enrolledCount <= 0 || classData.status === 'cancelled';
  const isActive = classData.status === 'published' || classData.status === 'started';
  const canCancel = !isDeletable && classData.status !== 'cancelled' && classData.status !== 'completed' && classData.enrolledCount > 0;
  const canEndNow = isSuperAdmin() && (classData.status === 'started' || classData.status === 'published');
  // Any action that lives in the ⋯ menu (so we can hide an empty menu).
  const hasMenuActions = isActive || isDeletable || canCancel || canEndNow;

  // ---- Useful stats ----
  const sortedSchedules = [...schedules].sort(
    (a, b) => new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime()
  );
  const countableSchedules = sortedSchedules.filter(s => s.status !== 'cancelled');
  const completedCount = sortedSchedules.filter(s => s.status === 'completed').length;
  const totalForProgress = countableSchedules.length || classData.totalSessions || 0;
  const progressPct = totalForProgress > 0 ? Math.round((completedCount / totalForProgress) * 100) : 0;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todaySession = sortedSchedules.find(s => {
    const d = new Date(s.sessionDate); d.setHours(0, 0, 0, 0);
    return d.getTime() === todayStart.getTime() && s.status !== 'cancelled';
  });
  const nextSession = sortedSchedules.find(s => {
    const d = new Date(s.sessionDate); d.setHours(0, 0, 0, 0);
    return d.getTime() > todayStart.getTime() && (s.status === 'scheduled' || s.status === 'rescheduled');
  });

  const seatsLeft = classData.maxStudents - classData.enrolledCount;
  const isFull = classData.enrolledCount >= classData.maxStudents;

  const activeStudents = enrolledStudents.filter(s => s.enrollmentStatus !== 'dropped' && s.enrollmentStatus !== 'transferred');
  const paidCount = activeStudents.filter(s => s.paymentStatus === 'paid').length;
  const unpaidCount = activeStudents.filter(s => s.paymentStatus !== 'paid').length;
  const collected = activeStudents.reduce((sum, s) => sum + (s.paidAmount || 0), 0);

  type EnrolledStudentRow = (typeof enrolledStudents)[number];
  const paymentRank = { paid: 0, partial: 1, pending: 2 } as const;
  const studentColumns: DataTableColumn<EnrolledStudentRow>[] = [
    {
      key: 'index',
      label: '#',
      align: 'center',
      defaultWidth: 56,
      sortable: false,
      render: (_student, index) => <span className="text-gray-500">{index + 1}</span>,
    },
    {
      key: 'student',
      label: 'นักเรียน',
      alwaysVisible: true,
      sortValue: (student) => student.name,
      render: (student) => (
        <div className="flex min-w-0 items-center gap-2">
          <StudentInfo
            student={{ name: student.name, nickname: student.nickname, birthdate: student.birthdate, schoolName: student.schoolName, gradeLevel: student.gradeLevel }}
            show={['nickname', 'age', 'school']}
            size="sm"
          />
          {student.enrollmentStatus === 'paused' && (
            <Pill tone="amber" size="sm" className="shrink-0">พักเรียน</Pill>
          )}
        </div>
      ),
    },
    {
      key: 'parent',
      label: 'ผู้ปกครอง',
      sortValue: (student) => student.parentName,
      stopPropagation: true,
      render: (student) => (
        <ParentInfo
          name={student.parentName}
          phone={student.parentPhone}
          href={student.parentId ? `/parents/${student.parentId}` : undefined}
          size="sm"
        />
      ),
    },
    {
      key: 'payment',
      label: 'การชำระเงิน',
      sortValue: (student) => paymentRank[student.paymentStatus],
      render: (student) => (
        <>
          {student.paymentStatus === 'paid' && (
            <Pill tone="green" size="sm">ชำระแล้ว</Pill>
          )}
          {student.paymentStatus === 'partial' && (
            <Pill tone="amber" size="sm">
              ชำระบางส่วน ({formatCurrency(student.paidAmount)})
            </Pill>
          )}
          {student.paymentStatus === 'pending' && (
            <Pill tone="red" size="sm">ยังไม่ชำระ</Pill>
          )}
        </>
      ),
    },
    {
      key: 'actions',
      label: 'จัดการ',
      align: 'right',
      defaultWidth: 56,
      sortable: false,
      stopPropagation: true,
      render: (student) => (
        <RowActions>
          {student.enrollmentStatus === 'paused' ? (
            <RowAction
              icon={PlayCircle}
              label="กลับมาเรียน"
              tone="success"
              disabled={resumingId === student.enrollmentId}
              onClick={() => handleResume(student.enrollmentId, student.nickname || student.name)}
            />
          ) : (
            <RowAction
              icon={PauseCircle}
              label="พักเรียนชั่วคราว"
              tone="warning"
              disabled={resumingId === student.enrollmentId}
              onClick={() => openPauseDialog(student.enrollmentId, student.nickname || student.name)}
            />
          )}
        </RowActions>
      ),
    },
  ];

  // Per-session flags shared by the row highlight and the status cell.
  const scheduleFlags = (schedule: ClassSchedule) => {
    const scheduleDate = new Date(schedule.sessionDate);
    scheduleDate.setHours(0, 0, 0, 0);
    const isPast = scheduleDate.getTime() < todayStart.getTime();
    const isToday = scheduleDate.getTime() === todayStart.getTime();
    const isNextUp = nextSession?.id === schedule.id;
    // Past-or-today scheduled sessions that still need attendance recorded.
    const needsCheck = schedule.status === 'scheduled' && (isToday || isPast);
    return { isToday, isNextUp, needsCheck };
  };
  const scheduleColumns: DataTableColumn<ClassSchedule>[] = [
    {
      key: 'index',
      label: '#',
      align: 'center',
      defaultWidth: 56,
      sortable: false,
      render: (_schedule, index) => index + 1,
    },
    {
      key: 'date',
      label: 'วันที่',
      alwaysVisible: true,
      sortValue: (schedule) => new Date(schedule.sessionDate).getTime(),
      render: (schedule) => {
        const { isToday, isNextUp } = scheduleFlags(schedule);
        return (
          <>
            <span className={isToday || isNextUp ? 'font-semibold' : ''}>
              {formatDate(schedule.sessionDate, 'short')}
            </span>
            {schedule.originalDate && (
              <span className="block text-sm text-gray-400">
                (จาก {formatDate(schedule.originalDate, 'short')})
              </span>
            )}
          </>
        );
      },
    },
    {
      key: 'status',
      label: 'สถานะ',
      stopPropagation: true,
      sortValue: (schedule) => schedule.status,
      render: (schedule) => {
        const { isNextUp, needsCheck } = scheduleFlags(schedule);
        // Past/today unchecked → open the เช็คชื่อ modal in place of a status badge
        if (needsCheck) {
          return (
            <Button
              className="bg-blue-600 hover:bg-blue-700"
              onClick={() => setAttendanceScheduleId(schedule.id)}
            >
              <Calendar className="h-4 w-4" />
              เช็คชื่อ
            </Button>
          );
        }
        return (
          <>
            {schedule.status === 'completed' && (
              <Pill tone="green" size="sm">เรียนแล้ว</Pill>
            )}
            {schedule.status === 'cancelled' && (
              <Pill tone="red" size="sm">ยกเลิก</Pill>
            )}
            {schedule.status === 'rescheduled' && (
              <Pill tone="orange" size="sm">เลื่อน</Pill>
            )}
            {schedule.status === 'scheduled' && (
              <Pill tone={isNextUp ? 'indigo' : 'gray'} size="sm">
                {isNextUp ? 'คาบถัดไป' : 'รอเรียน'}
              </Pill>
            )}
          </>
        );
      },
    },
  ];
  const scheduleRowClass = (schedule: ClassSchedule) => {
    const { isToday, isNextUp, needsCheck } = scheduleFlags(schedule);
    return isToday
      ? 'bg-blue-50/70'
      : needsCheck
      ? 'bg-amber-50/60'
      : isNextUp
      ? 'bg-primary/5'
      : '';
  };

  // phone menu rows: finger size
  const menuItem = 'max-lg:min-h-11 max-lg:text-base';
  const canUndoShift = !!classData.lastShiftDate && new Date(classData.lastShiftDate) >= todayStart;

  const time = `${classData.startTime.slice(0, 5)} - ${classData.endTime.slice(0, 5)} น.`;
  const statusKey = classData.status as keyof typeof statusLabels;

  const facts = (
    <>
      <DetailSection title="ข้อมูลคลาส" icon={Info}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3">
          <Fact label="วิชา" onHead>
            <SubjectBadge name={subject.name} color={subject.color} size="sm" wrap />
          </Fact>
          <Fact label="ระดับ">{subject.level || '-'}</Fact>
          <Fact label="ช่วงอายุ">{subject.ageRange.min}-{subject.ageRange.max} ปี</Fact>
          <Fact label="ครูผู้สอน" onHead>
            <TeacherBadge name={teacher.nickname || teacher.name} imageUrl={teacher.profileImage} size="md" />
          </Fact>
          <Fact label="สาขา" onHead>
            <BranchBadge branchId={branch.id} name={branch.name} size="sm" />
          </Fact>
          <Fact label="ห้องเรียน" onHead>{room.name}</Fact>
          <Fact label="วัน/เวลาเรียน" onHead>
            {classData.daysOfWeek.map(d => getDayName(d)).join(', ')}
            <span className="block text-gray-600">{time}</span>
          </Fact>
          <Fact label="วันเริ่ม - วันจบ" onHead>
            {formatDate(classData.startDate, 'short')} - {formatDate(classData.endDate, 'short')}
          </Fact>
          <Fact label="จำนวนครั้ง">{classData.totalSessions} ครั้ง</Fact>
          <Fact label="จำนวนนักเรียน" onHead={classData.enrolledCount >= 0}>
            <span className="num">{classData.enrolledCount}/{classData.maxStudents} คน</span>
            {classData.enrolledCount >= classData.maxStudents && (
              <span className="text-red-600 text-sm ml-2">(เต็ม)</span>
            )}
            {classData.enrolledCount < 0 && (
              <span className="text-red-600 text-sm ml-2">(ข้อมูลผิดพลาด)</span>
            )}
            {classData.enrolledCount < 0 && (
              <Button
                variant="outline"
                className="mt-2"
                onClick={async () => {
                  try {
                    await fixEnrolledCount(classId, 0);
                    toast.success('แก้ไขจำนวนนักเรียนเรียบร้อยแล้ว');
                    loadClassDetails();
                  } catch (error) {
                    toast.error('ไม่สามารถแก้ไขจำนวนนักเรียนได้');
                  }
                }}
              >
                รีเซ็ตจำนวนนักเรียนเป็น 0
              </Button>
            )}
          </Fact>
          <Fact label="นักเรียนขั้นต่ำ / สูงสุด">
            <span className="num">{classData.minStudents} / {classData.maxStudents} คน</span>
          </Fact>
        </dl>
        {classData.description && (
          <div>
            <p className="text-sm text-gray-500">คำอธิบาย</p>
            <p className="mt-1">{classData.description}</p>
          </div>
        )}
      </DetailSection>

      <DetailSection title="ราคา" icon={CreditCard}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3">
          <Fact label="ราคาคลาส">
            <span className="num text-2xl font-bold text-green-600">{formatCurrency(classData.pricing.totalPrice)}</span>
            <span className="num block text-sm font-normal text-gray-500">
              ({formatCurrency(classData.pricing.pricePerSession)}/ครั้ง)
            </span>
          </Fact>
          {classData.pricing.materialFee != null && classData.pricing.materialFee > 0 && (
            <Fact label="ค่าอุปกรณ์"><span className="num">{formatCurrency(classData.pricing.materialFee)}</span></Fact>
          )}
          {classData.pricing.registrationFee != null && classData.pricing.registrationFee > 0 && (
            <Fact label="ค่าลงทะเบียน"><span className="num">{formatCurrency(classData.pricing.registrationFee)}</span></Fact>
          )}
        </dl>
      </DetailSection>
    </>
  );

  return (
    <div className="app-page max-w-7xl mx-auto">
      <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title={classData.name}
        backHref="/classes"
        className="mb-0"
        description={
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={statusTones[statusKey] ?? 'gray'} size="sm">{statusLabels[statusKey]}</Pill>
            <SubjectBadge name={subject.name} color={subject.color} size="sm" />
            <BranchBadge branchId={branch.id} name={branch.name} size="sm" />
            <span className="num text-gray-500">รหัส {classData.code}</span>
          </div>
        }
        action={
          <>
            <Button asChild className="bg-blue-600 hover:bg-blue-700 text-white max-lg:hidden">
              <Link href={`/attendance/${classId}`}>
                <Calendar className="h-4 w-4" />
                เช็คชื่อ
              </Link>
            </Button>
            <ClassPrintMenu
              classId={classData.id}
              teacherId={classData.teacherId}
              open={printDoc}
              onOpen={setPrintDoc}
              students={enrolledStudents.map((s) => ({
                id: s.id,
                name: s.name,
                nickname: s.nickname,
                parentName: s.parentName,
              }))}
            />
            {isEditable && (
              <Button asChild variant="outline" className="max-lg:hidden">
                <Link href={`/classes/${classId}/edit`}>
                  <Edit className="h-4 w-4" />
                  แก้ไข
                </Link>
              </Button>
            )}

            {/* All the infrequent actions live in one ⋯ menu; on phones it also holds the print buttons */}
            <div className={hasMenuActions ? 'contents' : 'lg:hidden'}>
              <DropdownMenu>
                <Tooltip label="จัดการคลาส" box="inline-flex">
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="icon" aria-label="จัดการคลาส" disabled={deleting}>
                      {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                    </Button>
                  </DropdownMenuTrigger>
                </Tooltip>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => setPrintDoc('report')} className={cn(menuItem, 'lg:hidden')}>
                    <FileText className="h-4 w-4 mr-2" />
                    พิมพ์รายงาน
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setPrintDoc('certificate')} className={cn(menuItem, 'lg:hidden')}>
                    <Award className="h-4 w-4 mr-2" />
                    พิมพ์ประกาศนียบัตร
                  </DropdownMenuItem>
                  {isActive && (
                    <DropdownMenuItem onClick={() => setChangeResourceOpen(true)} className={menuItem}>
                      <ArrowLeftRight className="h-4 w-4 mr-2" />
                      เปลี่ยนครู/ห้อง
                    </DropdownMenuItem>
                  )}

                  {isActive && (
                    classData.pauseTo ? (
                      <DropdownMenuItem onClick={() => setResumeClassOpen(true)} className={cn(menuItem, 'text-green-700 focus:text-green-700')}>
                        <PlayCircle className="h-4 w-4 mr-2" />
                        กลับมาเรียน
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onClick={() => setPauseClassOpen(true)} className={cn(menuItem, 'text-amber-700 focus:text-amber-700')}>
                        <PauseCircle className="h-4 w-4 mr-2" />
                        พักทั้งคลาส
                      </DropdownMenuItem>
                    )
                  )}

                  {canEndNow && (
                    <DropdownMenuItem onClick={handleOpenEndClassDialog} className={cn(menuItem, 'text-orange-600 focus:text-orange-600')}>
                      <CheckCircle className="h-4 w-4 mr-2" />
                      จบคลาสเลย
                    </DropdownMenuItem>
                  )}

                  {canCancel && (
                    <DropdownMenuItem
                      onClick={() => setCancelClassOpen(true)}
                      className={cn(menuItem, 'text-red-600 focus:text-red-600')}
                    >
                      <AlertCircle className="h-4 w-4 mr-2" />
                      ยกเลิกคลาส
                    </DropdownMenuItem>
                  )}

                  {isDeletable && (
                    <DropdownMenuItem
                      onClick={() => setDeleteClassOpen(true)}
                      className={cn(menuItem, 'text-red-600 focus:text-red-600')}
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      ลบคลาส
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </>
        }
      />

      {/* Paused banner */}
      {classData.pauseTo && (
        <div className="app-panel flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-800">
          <PauseCircle className="h-4 w-4 shrink-0" />
          <span>
            คลาสนี้กำลังพักอยู่
            {classData.pauseFrom && (
              <> ตั้งแต่ {formatDate(classData.pauseFrom)}</>
            )}
            {' '}ถึง {formatDate(classData.pauseTo)} — กด “กลับมาเรียน” เพื่อจัดคาบที่เหลือใหม่
          </span>
        </div>
      )}

      {isPhone && (
        <>
          <ClassDetailPhone
            cls={classData}
            teacherName={teacher.nickname || teacher.name}
            roomName={room.name}
            time={time}
            done={completedCount}
            total={totalForProgress}
            students={enrolledStudents}
            loadingStudents={loadingStudents}
            paidCount={paidCount}
            unpaidCount={unpaidCount}
            collected={collected}
            sessions={sortedSchedules}
            flags={scheduleFlags}
            today={todaySession}
            next={nextSession}
            resumingId={resumingId}
            onPause={openPauseDialog}
            onResume={handleResume}
            onCheck={setAttendanceScheduleId}
            onHistory={schedules.some(s => s.status === 'rescheduled') ? () => setShowRescheduleHistory(true) : undefined}
            onUndoShift={canUndoShift ? () => setUndoShiftOpen(true) : undefined}
          />
          <DetailPanel className="app-panel">{facts}</DetailPanel>
        </>
      )}

      {!isPhone && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="min-w-0 lg:col-span-2 space-y-6">
          <DetailPanel>
            {/* At-a-glance class health */}
            <section className="grid grid-cols-2 divide-y lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-1.5 text-sm text-gray-500">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  ความคืบหน้า
                </div>
                <p className="num mt-1 text-2xl font-bold">
                  {completedCount}
                  <span className="text-base font-normal text-gray-400">/{totalForProgress} ครั้ง</span>
                </p>
                <Progress value={progressPct} className="mt-2 h-1.5 bg-gray-200" aria-label="ความคืบหน้า" />
              </div>

              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-1.5 text-sm text-gray-500">
                  <Users className="h-4 w-4 text-primary" />
                  ที่นั่ง
                </div>
                <p className="num mt-1 text-2xl font-bold">
                  {classData.enrolledCount}
                  <span className="text-base font-normal text-gray-400">/{classData.maxStudents} คน</span>
                </p>
                <p className="mt-0.5 text-sm">
                  {isFull ? (
                    <span className="font-medium text-red-600">เต็มแล้ว</span>
                  ) : (
                    <span className="text-green-600">ว่างอีก {seatsLeft} ที่</span>
                  )}
                </p>
              </div>

              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-1.5 text-sm text-gray-500">
                  <CreditCard className="h-4 w-4 text-primary" />
                  การชำระเงิน
                </div>
                <p className="num mt-1 text-2xl font-bold text-green-600">
                  {paidCount}
                  <span className="text-base font-normal text-gray-400">/{activeStudents.length} ชำระแล้ว</span>
                </p>
                <p className="mt-0.5 text-sm text-gray-500">
                  {unpaidCount > 0
                    ? <span className="text-red-600">ค้างชำระ {unpaidCount} คน</span>
                    : <>เก็บแล้ว {formatCurrency(collected)}</>}
                </p>
              </div>

              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-1.5 text-sm text-gray-500">
                  <CalendarClock className="h-4 w-4 text-primary" />
                  {todaySession ? 'คาบวันนี้' : 'คาบถัดไป'}
                </div>
                {todaySession ? (
                  <>
                    <p className="mt-1 text-base font-semibold text-blue-600">วันนี้</p>
                    <p className="text-sm text-gray-500">{time}</p>
                  </>
                ) : nextSession ? (
                  <>
                    <p className="mt-1 text-base font-semibold leading-snug">
                      {formatDate(nextSession.sessionDate, 'short')}
                    </p>
                    <p className="text-sm text-gray-500">{time}</p>
                  </>
                ) : (
                  <p className="mt-1 text-base font-semibold text-gray-400">— ไม่มี —</p>
                )}
              </div>
            </section>

            {facts}
          </DetailPanel>

          {/* Enrolled Students */}
          <Section
            title="นักเรียนที่ลงทะเบียน"
            icon={Users}
            count={enrolledStudents.length}
            action={
              <Button asChild variant="outline">
                <Link href={`/enrollments/by-class/${classId}`}>จัดการนักเรียน</Link>
              </Button>
            }
          >
            {loadingStudents ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
              </div>
            ) : enrolledStudents.length === 0 ? (
              <div className="text-center py-6 text-gray-500">
                ยังไม่มีนักเรียนลงทะเบียน
              </div>
            ) : (
              <DataTable
                storageKey="class-detail-students"
                columns={studentColumns}
                data={enrolledStudents}
                getRowId={(student) => student.enrollmentId}
                rowClassName={(student) => (student.enrollmentStatus === 'paused' ? 'bg-amber-50/60' : '')}
                emptyMessage="ยังไม่มีนักเรียนลงทะเบียน"
                emptyIcon={Users}
                hideFooter
              />
            )}
          </Section>
        </div>

        {/* Side — session-by-session list (tallest content) */}
        <div className="min-w-0 space-y-6 lg:sticky lg:top-6 lg:self-start">
          <Section
            title="รายละเอียดแต่ละครั้ง"
            icon={Calendar}
            count={sortedSchedules.length}
            action={schedules.some(s => s.status === 'rescheduled') && (
              <Button variant="outline" onClick={() => setShowRescheduleHistory(true)}>
                <History className="h-4 w-4" />
                ประวัติเลื่อน
              </Button>
            )}
          >
            {/* ลายกคลาสไปแล้วแต่ยังไม่ถึงวันคาบที่ถูกยก → เสนอปุ่มยกเลิก (ผปค.เปลี่ยนใจ) */}
            {canUndoShift && classData.lastShiftDate && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-800 dark:bg-amber-950/40">
                <p className="text-amber-800 dark:text-amber-200">
                  มีการลายกคลาส (คาบวันที่ {formatDate(classData.lastShiftDate, 'short')} ถูกเลื่อนออกไป)
                </p>
                <Button
                  variant="outline"
                  className="shrink-0"
                  onClick={() => setUndoShiftOpen(true)}
                >
                  <Undo2 className="h-4 w-4" />
                  ยกเลิกการเลื่อน
                </Button>
              </div>
            )}
            <div className="max-h-[640px] overflow-y-auto">
              <DataTable
                storageKey="class-detail-schedules"
                columns={scheduleColumns}
                data={sortedSchedules}
                getRowId={(schedule) => schedule.id}
                rowClassName={scheduleRowClass}
                emptyMessage="ยังไม่มีตารางเรียน"
                emptyIcon={Calendar}
                hideFooter
              />
            </div>
          </Section>
        </div>
      </div>
      )}
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={deleteClassOpen} onOpenChange={setDeleteClassOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบคลาส</AlertDialogTitle>
            <AlertDialogDescription>
              คุณแน่ใจหรือไม่ที่จะลบคลาส &quot;{classData.name}&quot;?
              การกระทำนี้ไม่สามารถยกเลิกได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-500 hover:bg-red-600">
              ลบคลาส
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Undo class shift (ยกเลิกการลายกคลาส) confirmation */}
      <AlertDialog open={undoShiftOpen} onOpenChange={setUndoShiftOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยกเลิกการลายกคลาส</AlertDialogTitle>
            <AlertDialogDescription>
              ตารางเรียนจะเลื่อนกลับตามเดิม โดยคาบวันที่{' '}
              {classData.lastShiftDate ? formatDate(classData.lastShiftDate, 'long') : ''} กลับมาเรียนตามปกติ
              และวันจบคลาสถอยกลับมาเท่าเดิม
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={undoingShift}>ไม่ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              disabled={undoingShift}
              onClick={async (e) => {
                e.preventDefault(); // keep dialog open while working
                setUndoingShift(true);
                try {
                  const result = await undoShiftClassFromSession(classId);
                  toast.success(
                    result.conflicts > 0
                      ? `เลื่อนตารางกลับแล้ว แต่พบคาบที่ห้อง/ครูชน ${result.conflicts} คาบ กรุณาตรวจสอบ`
                      : 'เลื่อนตารางกลับเรียบร้อยแล้ว'
                  );
                  setUndoShiftOpen(false);
                  await loadClassDetails();
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : 'ไม่สามารถยกเลิกการเลื่อนได้');
                } finally {
                  setUndoingShift(false);
                }
              }}
            >
              {undoingShift ? (
                <>
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                  กำลังเลื่อนกลับ...
                </>
              ) : (
                'ยืนยันเลื่อนกลับ'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cancel confirmation */}
      <AlertDialog open={cancelClassOpen} onOpenChange={setCancelClassOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการยกเลิกคลาส</AlertDialogTitle>
            <AlertDialogDescription>
              คุณแน่ใจหรือไม่ที่จะยกเลิกคลาส &quot;{classData.name}&quot;?
              {classData.enrolledCount > 0 && (
                <span className="block mt-2 text-red-600">
                  คลาสนี้มีนักเรียน {classData.enrolledCount} คน
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ไม่ยกเลิก</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancel} className="bg-red-500 hover:bg-red-600">
              ยืนยันยกเลิกคลาส
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* End Class Dialog */}
      <AlertDialog open={endClassDialogOpen} onOpenChange={setEndClassDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-orange-500" />
              จบคลาสเลย
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>ระบบจะดำเนินการดังนี้:</p>
                {endClassPreview && (
                  <div className="bg-gray-50 rounded-lg p-3 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">วันเรียนล่าสุด:</span>
                      <span className="font-medium">
                        {endClassPreview.lastSessionDate
                          ? formatDate(new Date(endClassPreview.lastSessionDate), 'long')
                          : 'ไม่มี (ใช้วันนี้)'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Session ที่เรียนแล้ว:</span>
                      <span className="font-medium text-green-600">{endClassPreview.completedSessions} ครั้ง</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Session ที่จะถูกยกเลิก:</span>
                      <span className="font-medium text-red-600">{endClassPreview.futureSessions} ครั้ง</span>
                    </div>
                    <div className="flex justify-between border-t pt-2">
                      <span className="text-gray-600">Session ทั้งหมด:</span>
                      <span className="font-medium">{endClassPreview.totalSessions} ครั้ง</span>
                    </div>
                  </div>
                )}
                <p className="text-orange-600 text-sm">
                  * สถานะคลาสจะเปลี่ยนเป็น &quot;จบแล้ว&quot; และ end_date จะถูกอัพเดทเป็นวันเรียนล่าสุด
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={endingClass}>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleEndClass}
              disabled={endingClass}
              className="bg-orange-500 hover:bg-orange-600"
            >
              {endingClass ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  กำลังดำเนินการ...
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  ยืนยันจบคลาส
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Pause student dialog */}
      <Dialog open={!!pauseTarget} onOpenChange={(o) => { if (!o) setPauseTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>พักเรียนชั่วคราว</DialogTitle>
            <DialogDescription>
              พักเรียนของ {pauseTarget?.studentName} ชั่วคราว — คาบตั้งแต่วันที่เลือกเป็นต้นไปจะกลายเป็นคาบชดเชย (makeup) ให้อัตโนมัติ และกลับมาเรียนได้ภายหลัง
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="text-sm font-medium">พักตั้งแต่วันที่</label>
              <DateRangePicker mode="single" value={pauseFrom} onChange={(d) => setPauseFrom(d || '')} placeholder="เลือกวันที่" className="mt-1" />
            </div>
            <div>
              <label className="text-sm font-medium">เหตุผล</label>
              <Input value={pauseReason} onChange={(e) => setPauseReason(e.target.value)} placeholder="เช่น ไปต่างประเทศ 1 เดือน" className="mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPauseTarget(null)} disabled={pauseBusy}>ยกเลิก</Button>
            <Button onClick={handlePause} disabled={pauseBusy || !pauseFrom} className="bg-amber-600 hover:bg-amber-700">
              {pauseBusy ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />กำลังพัก...</> : 'ยืนยันพักเรียน'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Reschedule History Dialog */}
      {classData && (
        <RescheduleHistoryDialog
          open={showRescheduleHistory}
          onOpenChange={setShowRescheduleHistory}
          classId={classId}
          className={classData.name}
        />
      )}

      {classData && teacher && room && (
        <ChangeResourceDialog
          open={changeResourceOpen}
          onOpenChange={setChangeResourceOpen}
          classData={classData}
          currentTeacher={teacher}
          currentRoom={room}
          onSuccess={() => loadClassDetails()}
        />
      )}

      {classData && (
        <>
          <PauseClassDialog
            open={pauseClassOpen}
            onOpenChange={setPauseClassOpen}
            classData={classData}
            onSuccess={async () => {
              // mode-A auto-rebooks and finishes; mode-B leaves the class paused
              // (the "กลับมาเรียน" button opens the editor later). Just refresh.
              await loadClassDetails();
            }}
          />
          <ResumeClassDialog
            open={resumeClassOpen}
            onOpenChange={setResumeClassOpen}
            classData={classData}
            onSuccess={() => loadClassDetails()}
          />
        </>
      )}

      {/* Attendance check modal — opened from a session row */}
      {classData && attendanceScheduleId && (
        <AttendanceDialog
          open={!!attendanceScheduleId}
          onOpenChange={(o) => { if (!o) setAttendanceScheduleId(null); }}
          classId={classId}
          className={classData.name}
          classCode={classData.code}
          scheduleId={attendanceScheduleId}
          onSaved={() => { setAttendanceScheduleId(null); loadClassDetails(); }}
        />
      )}

      {/* Phone: the two everyday actions, always in reach */}
      <div className="app-foot">
        {isEditable && (
          <Button asChild variant="outline" size="lg" className="px-4">
            <Link href={`/classes/${classId}/edit`}><Edit className="size-5" />แก้ไข</Link>
          </Button>
        )}
        <Button asChild size="lg" className="min-w-0 flex-1">
          <Link href={`/attendance/${classId}`}><Calendar className="size-5" />เช็คชื่อ</Link>
        </Button>
      </div>
    </div>
  );
}