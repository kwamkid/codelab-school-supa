// app/(admin)/trial/[id]/page.tsx

'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  TestTube,
  Mail,
  User,
  Clock,
  GraduationCap,
  Plus,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  AlertCircle,
  PhoneCall,
  CalendarCheck,
  UserPlus,
  MoreVertical,
  History,
  Pencil,
  Phone,
  Save,
  Building2,
  Loader2
} from 'lucide-react';
import { toast } from 'sonner';
import { useSearchParams } from 'next/navigation';
import { TrialBooking, TrialSession, Subject, Teacher, Branch, Room } from '@/types/models';
import {
  getTrialBooking,
  getTrialSessionsByBooking,
  updateBookingStatus,
  updateTrialSession,
  cancelTrialSession,
  updateTrialBooking,
  updateBookingBranch,
  cancelTrialBooking,
  deduplicateBookingStudents,
  deleteBookingStudent
} from '@/lib/services/trial-bookings';
import { getSubjects } from '@/lib/services/subjects';
import { getTeachers } from '@/lib/services/teachers';
import { getBranches } from '@/lib/services/branches';
import { getRoomsByBranch } from '@/lib/services/rooms';
import { formatDate, calculateAge } from '@/lib/utils';
import TrialSessionDialog from '@/components/trial/trial-session-dialog';
import ContactHistorySection from '@/components/trial/contact-history-section';
import ConvertToStudentDialog from '@/components/trial/convert-to-student-dialog';
import RescheduleTrialDialog from '@/components/trial/reschedule-trial-dialog';
import { CancelBookingDialog } from '@/components/trial/cancel-booking-dialog';
import { GradeLevelCombobox } from '@/components/ui/grade-level-combobox';
import { SchoolNameCombobox } from '@/components/ui/school-name-combobox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageLoading } from '@/components/ui/loading';
import { useAuth } from '@/hooks/useAuth';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import { usePageRefresh } from '@/hooks/usePageRefresh';
import { TrialProgress } from '@/components/trial/trial-progress';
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
import { BranchBadge } from '@/components/ui/branch-badge';
import { FormSelect } from '@/components/ui/form-select';
import { SubjectBadge } from '@/components/ui/subject-badge';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { DetailPanel, DetailSection, DetailRows, DetailRow } from '@/components/ui/detail-panel';
import { Pill, type PillTone } from '@/components/ui/pill';
import { Tooltip } from '@/components/ui/tooltip';
import Link from 'next/link';


const statusConfig = {
  new: { label: 'ใหม่', color: 'bg-blue-100 text-blue-700', icon: AlertCircle },
  contacted: { label: 'ติดต่อแล้ว', color: 'bg-yellow-100 text-yellow-700', icon: PhoneCall },
  scheduled: { label: 'นัดหมายแล้ว', color: 'bg-purple-100 text-purple-700', icon: CalendarCheck },
  completed: { label: 'เรียนแล้ว', color: 'bg-green-100 text-green-700', icon: CheckCircle },
  converted: { label: 'ลงทะเบียนแล้ว', color: 'bg-emerald-100 text-emerald-700', icon: UserPlus },
  cancelled: { label: 'ยกเลิก', color: 'bg-gray-100 text-gray-700', icon: XCircle }
};

const sourceConfig = {
  online: { label: 'Online', color: 'bg-blue-100 text-blue-700' },
  walkin: { label: 'Walk-in', color: 'bg-green-100 text-green-700' },
  phone: { label: 'โทรศัพท์', color: 'bg-purple-100 text-purple-700' }
};

export default function TrialBookingDetailPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { adminUser } = useAuth();
  const isPhone = useIsAppShell();
  const isSuperAdmin = adminUser?.role === 'super_admin';
  const [booking, setBooking] = useState<TrialBooking | null>(null);
  const [sessions, setSessions] = useState<TrialSession[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [rooms, setRooms] = useState<Record<string, Room[]>>({});
  const [loading, setLoading] = useState(true);
  
  // Edit states
  const [editingParent, setEditingParent] = useState(false);
  const [editingStudent, setEditingStudent] = useState<number | null>(null);
  const [savingBranch, setSavingBranch] = useState(false);
  const [tempParentData, setTempParentData] = useState({ name: '', phone: '' });
  const [tempStudentData, setTempStudentData] = useState<any>({});
  const [tempBranchId, setTempBranchId] = useState<string>('');
  
  // Modal states
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<TrialSession | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<string>('');
  const [savingSessionId, setSavingSessionId] = useState<string | null>(null);
  const [cancelSessionId, setCancelSessionId] = useState<string | null>(null);
  const [deleteStudentIndex, setDeleteStudentIndex] = useState<number | null>(null);

  useEffect(() => {
    if (params.id) {
      loadData();
    }
  }, [params.id]);

  useEffect(() => {
    const action = searchParams.get('action');
    const sessionId = searchParams.get('sessionId');
    
    if (action === 'reschedule' && sessionId && sessions.length > 0) {
      const sessionToReschedule = sessions.find(s => s.id === sessionId);
      if (sessionToReschedule) {
        setSelectedSession(sessionToReschedule);
        setRescheduleModalOpen(true);
        
        router.replace(`/trial/${params.id}`, { scroll: false });
      }
    }
  }, [searchParams, sessions, router, params.id]);
  
  /** `silent` = keep the page on screen (pull to refresh) */
  const loadData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      // Auto-fix duplicate students from earlier bug
      await deduplicateBookingStudents(params.id).catch(() => {});

      const [bookingData, subjectsData, teachersData, branchesData] = await Promise.all([
        getTrialBooking(params.id),
        getSubjects(),
        getTeachers(),
        getBranches()
      ]);

      if (!bookingData) {
        toast.error('ไม่พบข้อมูลการจอง');
        router.push('/trial');
        return;
      }

      setBooking(bookingData);
      setSubjects(subjectsData.filter(s => s.isActive));
      setTeachers(teachersData.filter(t => t.isActive));
      setBranches(branchesData.filter(b => b.isActive));
      
      const sessionsData = await getTrialSessionsByBooking(params.id);
      setSessions(sessionsData);
      
      const roomsData: Record<string, Room[]> = {};
      for (const branch of branchesData) {
        const branchRooms = await getRoomsByBranch(branch.id);
        roomsData[branch.id] = branchRooms;
      }
      setRooms(roomsData);
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('เกิดข้อผิดพลาดในการโหลดข้อมูล');
    } finally {
      setLoading(false);
    }
  };

  usePageRefresh(() => loadData(true));

  const handleStatusUpdate = async (newStatus: TrialBooking['status'], note?: string) => {
    if (!booking) return;
    
    try {
      await updateBookingStatus(booking.id, newStatus, note);
      setBooking({ ...booking, status: newStatus });
      toast.success('อัพเดทสถานะเรียบร้อย');
    } catch (error) {
      console.error('Error updating status:', error);
      toast.error('ไม่สามารถอัพเดทสถานะได้');
    }
  };

  const handleParentEdit = () => {
    if (!booking) return;
    setTempParentData({ name: booking.parentName, phone: booking.parentPhone });
    setEditingParent(true);
  };

  const handleParentSave = async () => {
    if (!booking) return;
    
    try {
      await updateTrialBooking(booking.id, {
        parentName: tempParentData.name,
        parentPhone: tempParentData.phone
      });
      
      setBooking({ ...booking, parentName: tempParentData.name, parentPhone: tempParentData.phone });
      setEditingParent(false);
      toast.success('บันทึกข้อมูลผู้ปกครองเรียบร้อย');
    } catch (error) {
      console.error('Error updating parent:', error);
      toast.error('ไม่สามารถบันทึกข้อมูลได้');
    }
  };

  const handleStudentEdit = (idx: number) => {
    if (!booking) return;
    const student = booking.students[idx];
    setTempStudentData({
      name: student.name,
      birthdate: student.birthdate
        ? new Date(student.birthdate).toISOString().split('T')[0]
        : '',
      schoolName: student.schoolName || '',
      gradeLevel: student.gradeLevel || ''
    });
    setEditingStudent(idx);
  };

  const handleStudentSave = async () => {
    if (!booking || editingStudent === null) return;
    
    // Validate student data
    if (!tempStudentData.name.trim()) {
      toast.error('กรุณากรอกชื่อนักเรียน');
      return;
    }
    
    // Validate birthdate if provided
    if (tempStudentData.birthdate) {
      const age = calculateAge(new Date(tempStudentData.birthdate));
      if (age < 3 || age > 22) {
        toast.error('อายุนักเรียนต้องอยู่ระหว่าง 3-22 ปี');
        return;
      }
    }
    
    try {
      const updatedStudents = [...booking.students];
      updatedStudents[editingStudent] = {
        ...updatedStudents[editingStudent],
        name: tempStudentData.name,
        schoolName: tempStudentData.schoolName,
        gradeLevel: tempStudentData.gradeLevel,
        ...(tempStudentData.birthdate && { birthdate: new Date(tempStudentData.birthdate) })
      };
      
      await updateTrialBooking(booking.id, { students: updatedStudents });
      
      setBooking({ ...booking, students: updatedStudents });
      setEditingStudent(null);
      toast.success('บันทึกข้อมูลนักเรียนเรียบร้อย');
    } catch (error) {
      console.error('Error updating student:', error);
      toast.error('ไม่สามารถบันทึกข้อมูลได้');
    }
  };

  const handleDeleteStudent = async () => {
    if (!booking || deleteStudentIndex === null) return;
    try {
      await deleteBookingStudent(params.id, deleteStudentIndex);
      const updatedStudents = booking.students.filter((_, i) => i !== deleteStudentIndex);
      setBooking({ ...booking, students: updatedStudents });
      toast.success('ลบนักเรียนเรียบร้อย');
    } catch (error: any) {
      console.error('Error deleting student:', error);
      toast.error(error?.message || 'ไม่สามารถลบนักเรียนได้');
    } finally {
      setDeleteStudentIndex(null);
    }
  };

  const handleBranchSave = async () => {
    if (!booking || !tempBranchId || savingBranch) return;

    setSavingBranch(true);
    try {
      await updateBookingBranch(booking.id, tempBranchId);
      setBooking({ ...booking, branchId: tempBranchId });
      toast.success('บันทึกข้อมูลสาขาเรียบร้อย');
    } catch (error) {
      console.error('Error updating branch:', error);
      toast.error('ไม่สามารถบันทึกข้อมูลได้');
    } finally {
      setSavingBranch(false);
    }
  };

  const handleCancelBooking = async (reason: string) => {
    if (!booking) return;
    
    await cancelTrialBooking(booking.id, reason);
    
    setBooking({ ...booking, status: 'cancelled' });
    toast.success('ยกเลิกทดลองเรียนเรียบร้อย');
    
    loadData();
  };

  const handleSessionCreated = () => {
    loadData();
    setSessionModalOpen(false);
    setSelectedStudent('');
  };

  const handleSessionUpdated = () => {
    loadData();
  };

  const handleConversionSuccess = () => {
    loadData();
    setConvertModalOpen(false);
    setSelectedSession(null);
  };

  const handleRescheduleSuccess = () => {
    loadData();
    setRescheduleModalOpen(false);
    setSelectedSession(null);
    
    router.replace(`/trial/${params.id}`, { scroll: false });
  };

  const getStatusBadge = (status: TrialBooking['status']) => {
    const config = statusConfig[status];
    const Icon = config.icon;
    return (
      <Badge className={config.color}>
        <Icon className="h-3 w-3 mr-1" />
        {config.label}
      </Badge>
    );
  };

  const getSourceBadge = (source: TrialBooking['source']) => {
    const config = sourceConfig[source];
    return (
      <Badge className={config.color}>
        {config.label}
      </Badge>
    );
  };

  if (loading) {
    return <PageLoading />;
  }

  if (!booking) return null;

  const unscheduledStudents = booking.students.filter(student => 
    !sessions.some(session => session.studentName === student.name)
  );

  // Phone: the one filled button in the foot bar = the next step; the same button up in the header steps aside
  const mainStep: 'schedule' | 'contacted' | 'scheduled' | 'enroll' | null =
    booking.status === 'completed' ? 'enroll'
      : booking.status !== 'new' && booking.status !== 'contacted' ? null
      : booking.branchId && unscheduledStudents.length > 0 ? 'schedule'
      : booking.status === 'new' ? 'contacted'
      : sessions.length > 0 ? 'scheduled'
      : null;
  const openSchedulerFor = (studentName: string) => { setSelectedStudent(studentName); setSessionModalOpen(true); };
  const goToContactLog = () => {
    const box = document.getElementById('trial-contact-log');
    box?.querySelector('textarea')?.focus({ preventScroll: true });
    box?.scrollIntoView({ block: 'start' });
  };

  const markSession = async (session: TrialSession, status: 'attended' | 'absent') => {
    setSavingSessionId(session.id);
    try {
      await updateTrialSession(session.id, { status, attended: status === 'attended' });
      const updated = sessions.map(s => s.id === session.id ? { ...s, status } : s);
      if (updated.every(s => s.status === 'attended' || s.status === 'absent' || s.status === 'cancelled' || s.converted)) {
        await updateBookingStatus(booking.id, 'completed');
      }
      toast.success(status === 'attended' ? 'บันทึกการเข้าเรียนสำเร็จ' : 'บันทึกว่าไม่มาเรียน');
      loadData();
    } catch { toast.error('เกิดข้อผิดพลาด'); } finally { setSavingSessionId(null); }
  };

  const toDateValue = (v: unknown): Date => (v instanceof Date ? v : new Date(((v as { seconds?: number })?.seconds ?? 0) * 1000));

  const sessionState = (session: TrialSession, isPast: boolean): { label: string; tone: PillTone; dot: string } =>
    session.converted ? { label: 'ลงทะเบียนแล้ว', tone: 'emerald', dot: 'bg-emerald-500' }
      : session.status === 'attended' ? { label: 'เข้าเรียนแล้ว', tone: 'green', dot: 'bg-green-500' }
      : session.status === 'absent' ? { label: 'ไม่มาเรียน', tone: 'red', dot: 'bg-red-500' }
      : session.status === 'cancelled' ? { label: 'ยกเลิก', tone: 'gray', dot: 'bg-gray-300' }
      : isPast ? { label: 'รอบันทึกการมาเรียน', tone: 'amber', dot: 'bg-amber-500' }
      : { label: 'รอถึงวัน', tone: 'violet', dot: 'bg-violet-500' };

  const branchName = booking.branchId ? branches.find(b => b.id === booking.branchId)?.name : undefined;

  return (
    <div className="trial-detail app-page max-w-7xl mx-auto">
      <div className="space-y-4 lg:space-y-6">
      {/* Header: who + where we are + what to do next */}
      <PageHeader
        title={booking.parentName || 'การจองทดลองเรียน'}
        icon={TestTube}
        iconColor="text-red-500"
        backHref="/trial"
        className="mb-0"
        description={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-gray-600">จองทดลองเรียนเมื่อ {formatDate(booking.createdAt, 'full')}</span>
            {getStatusBadge(booking.status)}
            {getSourceBadge(booking.source)}
            {booking.branchId && <BranchBadge branchId={booking.branchId} name={branchName} size="sm" />}
          </div>
        }
        action={
          <>
            {booking.status === 'new' && (
              <Button
                onClick={() => handleStatusUpdate('contacted')}
                variant={isPhone ? 'outline' : 'default'}
                className={mainStep === 'contacted' ? 'max-lg:hidden' : undefined}
              >
                <PhoneCall className="h-4 w-4" />
                บันทึกว่าติดต่อแล้ว
              </Button>
            )}
            {booking.status === 'contacted' && sessions.length > 0 && (
              <Button
                onClick={() => handleStatusUpdate('scheduled')}
                variant={isPhone ? 'outline' : 'default'}
                className={mainStep === 'scheduled' ? 'max-lg:hidden' : undefined}
              >
                <CalendarCheck className="h-4 w-4" />
                เปลี่ยนเป็นนัดหมายแล้ว
              </Button>
            )}
            {booking.status === 'completed' && (
              <Button asChild className="bg-emerald-600 hover:bg-emerald-700 max-lg:hidden">
                <Link href={`/enrollments/new?from=trial&bookingId=${booking.id}`}>
                  <UserPlus className="h-4 w-4" />
                  ลงทะเบียนเรียน
                </Link>
              </Button>
            )}
            {booking.status === 'contacted' && (
              <Button onClick={() => handleStatusUpdate('new')} variant="ghost" className="text-gray-500">
                กลับเป็นใหม่
              </Button>
            )}
            {(booking.status === 'new' || booking.status === 'contacted' || booking.status === 'scheduled') && (
              <Button
                onClick={() => setCancelDialogOpen(true)}
                variant="outline"
                className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
              >
                <XCircle className="h-4 w-4" />
                ยกเลิก
              </Button>
            )}
          </>
        }
      />

      <TrialProgress status={booking.status} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6 items-start">
        {/* Left: one sheet — parent, then each student with their trial sessions */}
        <DetailPanel className="trial-panel lg:col-span-2">
          <DetailSection
            title="ผู้ปกครอง"
            icon={User}
            action={!editingParent && (
              <Tooltip label="แก้ไขผู้ปกครอง">
                <Button variant="ghost" size="icon" aria-label="แก้ไขผู้ปกครอง" onClick={handleParentEdit}>
                  <Edit className="h-4 w-4" />
                </Button>
              </Tooltip>
            )}
          >
            {editingParent ? (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>ชื่อ-นามสกุล</Label>
                    <Input
                      value={tempParentData.name}
                      onChange={(e) => setTempParentData(prev => ({ ...prev, name: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>เบอร์โทรศัพท์</Label>
                    <Input
                      value={tempParentData.phone}
                      onChange={(e) => setTempParentData(prev => ({ ...prev, phone: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button onClick={handleParentSave}>
                    <Save className="h-4 w-4" />
                    บันทึก
                  </Button>
                  <Button variant="outline" onClick={() => setEditingParent(false)}>ยกเลิก</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
                <ParentInfo name={booking.parentName} phone={booking.parentPhone} size="lg" />
                {booking.parentEmail && (
                  <span className="flex items-center gap-1.5 text-gray-600">
                    <Mail className="h-4 w-4 text-gray-400" />
                    {booking.parentEmail}
                  </span>
                )}
                {!booking.branchId && <Pill tone="amber">ยังไม่ได้เลือกสาขา</Pill>}
                {booking.parentPhone && (
                  <a href={`tel:${booking.parentPhone}`} className="tone-btn trial-act m-pressable basis-full lg:hidden" data-tone="green"><Phone />โทร</a>
                )}
              </div>
            )}
          </DetailSection>

          {!booking.branchId && (
            <DetailSection>
              <Alert className="bg-amber-50 border-amber-200">
                <AlertCircle className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800">
                  กรุณาเลือกสาขาก่อนจึงจะสามารถนัดหมายทดลองเรียนได้
                </AlertDescription>
              </Alert>
              <div className="mt-4 flex max-w-xl gap-2">
                <div className="min-w-0 flex-1">
                  <FormSelect
                    value={tempBranchId}
                    onValueChange={setTempBranchId}
                    placeholder="เลือกสาขา"
                    options={branches.map((b) => ({ value: b.id, label: b.name }))}
                  />
                </div>
                <Button onClick={handleBranchSave} disabled={!tempBranchId || savingBranch}>บันทึกสาขา</Button>
              </div>
            </DetailSection>
          )}

          {booking.branchId && booking.students.map((student, studentIdx) => {
            const studentSessions = sessions.filter(s => s.studentName === student.name);
            const openScheduler = () => openSchedulerFor(student.name);
            return (
              <DetailSection
                key={studentIdx}
                title={booking.students.length > 1 ? `นักเรียนคนที่ ${studentIdx + 1}` : 'นักเรียน'}
                icon={GraduationCap}
                action={
                  <>
                    <Tooltip label="แก้ไขนักเรียน">
                      <Button variant="ghost" size="icon" aria-label="แก้ไขนักเรียน" onClick={() => handleStudentEdit(studentIdx)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                    </Tooltip>
                    {isSuperAdmin && booking.students.length > 1 && (
                      <Tooltip label="ลบนักเรียนออกจากการจอง">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="ลบนักเรียน"
                          className="text-red-500 hover:text-red-700 hover:bg-red-50"
                          onClick={() => setDeleteStudentIndex(studentIdx)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </Tooltip>
                    )}
                  </>
                }
              >
                {editingStudent === studentIdx ? (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        placeholder="ชื่อ-นามสกุล"
                        value={tempStudentData.name}
                        onChange={(e) => setTempStudentData(prev => ({ ...prev, name: e.target.value }))}
                      />
                      <div>
                        <DateRangePicker
                          mode="single"
                          value={tempStudentData.birthdate}
                          onChange={(date) => setTempStudentData(prev => ({ ...prev, birthdate: date || '' }))}
                          maxDate={new Date()}
                          placeholder="วันเกิด"
                        />
                        {tempStudentData.birthdate && (
                          <p className="text-sm text-gray-500 mt-1">อายุ: {calculateAge(new Date(tempStudentData.birthdate))} ปี</p>
                        )}
                      </div>
                      <SchoolNameCombobox
                        placeholder="โรงเรียน"
                        value={tempStudentData.schoolName}
                        onChange={(value) => setTempStudentData(prev => ({ ...prev, schoolName: value }))}
                      />
                      <GradeLevelCombobox
                        value={tempStudentData.gradeLevel}
                        onChange={(value) => setTempStudentData(prev => ({ ...prev, gradeLevel: value }))}
                        placeholder="ระดับชั้น..."
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button onClick={handleStudentSave}>บันทึก</Button>
                      <Button variant="outline" onClick={() => setEditingStudent(null)}>ยกเลิก</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <StudentInfo student={student} size="lg" />
                    {student.subjectInterests.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm text-gray-500">สนใจ</span>
                        {student.subjectInterests.map(subjectId => {
                          const subject = subjects.find(s => s.id === subjectId);
                          return subject ? <SubjectBadge key={subjectId} name={subject.name} color={subject.color} size="sm" /> : null;
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Trial sessions — rows, not boxes */}
                {studentSessions.length > 0 ? (
                  <DetailRows className="rounded-lg bg-muted/40 px-3 py-3">
                    {studentSessions.map((session) => {
                      const subject = subjects.find(s => s.id === session.subjectId);
                      const teacher = teachers.find(t => t.id === session.teacherId);
                      const branch = branches.find(b => b.id === session.branchId);
                      const room = rooms[session.branchId]?.find(r => r.id === session.roomId);
                      const isPast = new Date(session.scheduledDate) < new Date();
                      const state = sessionState(session, isPast);
                      return (
                        <DetailRow
                          key={session.id}
                          dotClassName={state.dot}
                          muted={session.status === 'cancelled'}
                          right={
                            <DropdownMenu>
                              <Tooltip label="จัดการนัดหมาย">
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" aria-label="จัดการนัดหมาย">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                              </Tooltip>
                              <DropdownMenuContent align="end" className="w-56 z-50">
                                {session.converted ? (
                                  <DropdownMenuItem disabled className="text-gray-400">
                                    <CheckCircle className="h-4 w-4 mr-2" />
                                    ลงทะเบียนเรียบร้อยแล้ว
                                  </DropdownMenuItem>
                                ) : (
                                  <>
                                    {(session.status === 'scheduled' || session.status === 'cancelled' || session.status === 'absent') && (
                                      <DropdownMenuItem onSelect={() => { setSelectedSession(session); setRescheduleModalOpen(true); }}>
                                        <Edit className="h-4 w-4 mr-2" />
                                        {session.status === 'cancelled' ? 'นัดวันใหม่' : 'เลื่อนนัด'}
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onSelect={() => router.push(`/enrollments/new?from=trial&bookingId=${booking.id}&sessionId=${session.id}`)}
                                      className="text-green-600 focus:text-green-600"
                                    >
                                      <UserPlus className="h-4 w-4 mr-2" />
                                      ลงทะเบียนเรียน
                                    </DropdownMenuItem>
                                    {session.status === 'scheduled' && !isPast && (
                                      <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem className="text-red-600 focus:text-red-600" onSelect={() => setCancelSessionId(session.id)}>
                                          <XCircle className="h-4 w-4 mr-2" />
                                          ยกเลิกนัดหมาย
                                        </DropdownMenuItem>
                                      </>
                                    )}
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          }
                        >
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="font-medium">{formatDate(session.scheduledDate)}</span>
                            <span className="num text-gray-600">{session.startTime?.slice(0, 5)}–{session.endTime?.slice(0, 5)}</span>
                            {subject && <SubjectBadge name={subject.name} color={subject.color} size="sm" />}
                            <Pill tone={state.tone} size="sm">{state.label}</Pill>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-gray-600">
                            <span className="flex items-center gap-1.5"><User className="h-4 w-4 text-gray-400" />ครู{teacher?.nickname || teacher?.name || ' -'}</span>
                            <span className="flex items-center gap-1.5"><Building2 className="h-4 w-4 text-gray-400" />ห้อง {session.roomName || room?.name || '-'}</span>
                            {branch && branch.id !== booking.branchId && <BranchBadge branchId={branch.id} name={branch.name} size="sm" />}
                            {session.rescheduleHistory && session.rescheduleHistory.length > 0 && (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button variant="link" className="h-auto p-0 text-gray-600">
                                    <History className="h-4 w-4" />
                                    เลื่อน {session.rescheduleHistory.length} ครั้ง
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-80">
                                  <div className="space-y-3">
                                    <h4 className="font-medium flex items-center gap-2"><Clock className="h-4 w-4" />ประวัติการเลื่อนนัด</h4>
                                    <div className="space-y-3 max-h-64 overflow-y-auto">
                                      {session.rescheduleHistory.map((history, idx) => (
                                        <div key={idx} className="text-sm border-l-2 border-gray-200 pl-3">
                                          <div className="font-medium mb-1">ครั้งที่ {idx + 1}</div>
                                          <div className="text-gray-600 space-y-0.5">
                                            <div><span className="text-gray-500">จาก:</span> {formatDate(toDateValue(history.originalDate))} {history.originalTime}</div>
                                            <div><span className="text-gray-500">เป็น:</span> {formatDate(toDateValue(history.newDate))} {history.newTime}</div>
                                            <div><span className="text-gray-500">เหตุผล:</span> {history.reason}</div>
                                            <div><span className="text-gray-500">เมื่อ:</span> {formatDate(toDateValue(history.rescheduledAt), 'full')}</div>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </PopoverContent>
                              </Popover>
                            )}
                          </div>
                          {!session.converted && session.status === 'scheduled' && isPast && (
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                className="bg-green-50 hover:bg-green-100 text-green-700 border-green-300"
                                disabled={savingSessionId === session.id}
                                onClick={() => markSession(session, 'attended')}
                              >
                                {savingSessionId === session.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                                มาเรียน
                              </Button>
                              <Button
                                variant="outline"
                                className="bg-red-50 hover:bg-red-100 text-red-700 border-red-300"
                                disabled={savingSessionId === session.id}
                                onClick={() => markSession(session, 'absent')}
                              >
                                {savingSessionId === session.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                                ไม่มา
                              </Button>
                            </div>
                          )}
                        </DetailRow>
                      );
                    })}
                  </DetailRows>
                ) : null}

                {studentSessions.length > 0 ? (
                  <Button variant="ghost" className="text-gray-600" onClick={openScheduler}>
                    <Plus className="h-4 w-4" />
                    เพิ่มนัดหมาย
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50 px-4 py-3">
                    <span className="text-red-700">ยังไม่มีนัดทดลองเรียน</span>
                    <Button
                      onClick={openScheduler}
                      variant={isPhone && mainStep ? 'outline' : 'default'}
                      className={mainStep === 'schedule' && booking.students.length === 1 ? 'max-lg:hidden' : undefined}
                    >
                      <CalendarCheck className="h-4 w-4" />
                      นัดทดลองเรียน
                    </Button>
                  </div>
                )}
              </DetailSection>
            );
          })}
        </DetailPanel>

        {/* Right: contact history */}
        <ContactHistorySection booking={booking} onUpdate={() => loadData()} />
      </div>

      </div>

      {/* Phone: note + next step, always in reach */}
      <div className="app-foot">
        <Button variant="outline" size="lg" className={mainStep ? 'px-4' : 'flex-1 px-4'} onClick={goToContactLog}>
          <Pencil className="size-5" />
          จดบันทึก
        </Button>
        {mainStep === 'schedule' && (
          <Button size="lg" className="min-w-0 flex-1 px-4" onClick={() => openSchedulerFor(unscheduledStudents[0].name)}>
            <CalendarCheck className="size-5" />
            นัดวันทดลอง
          </Button>
        )}
        {mainStep === 'contacted' && (
          <Button size="lg" className="min-w-0 flex-1 px-4" onClick={() => handleStatusUpdate('contacted')}>
            <PhoneCall className="size-5" />
            ติดต่อแล้ว
          </Button>
        )}
        {mainStep === 'scheduled' && (
          <Button size="lg" className="min-w-0 flex-1 px-4" onClick={() => handleStatusUpdate('scheduled')}>
            <CalendarCheck className="size-5" />
            นัดหมายแล้ว
          </Button>
        )}
        {mainStep === 'enroll' && (
          <Button size="lg" className="min-w-0 flex-1 px-4" asChild>
            <Link href={`/enrollments/new?from=trial&bookingId=${booking.id}`}>
              <UserPlus className="size-5" />
              ลงทะเบียนเรียน
            </Link>
          </Button>
        )}
      </div>

      {/* Modals */}
      {sessionModalOpen && booking.branchId && (
        <TrialSessionDialog
          isOpen={sessionModalOpen}
          onClose={() => {
            setSessionModalOpen(false);
            setSelectedStudent('');
          }}
          bookingId={booking.id}
          bookingBranchId={booking.branchId}
          students={booking.students}
          defaultStudent={selectedStudent}
          subjects={subjects}
          teachers={teachers}
          branches={branches}
          onSuccess={handleSessionCreated}
        />
      )}

      {convertModalOpen && selectedSession && (
        <ConvertToStudentDialog
          isOpen={convertModalOpen}
          onClose={() => {
            setConvertModalOpen(false);
            setSelectedSession(null);
          }}
          booking={booking}
          session={selectedSession}
          onSuccess={handleConversionSuccess}
        />
      )}

      {rescheduleModalOpen && selectedSession && (
        <RescheduleTrialDialog
          isOpen={rescheduleModalOpen}
          onClose={() => {
            setRescheduleModalOpen(false);
            setSelectedSession(null);
          }}
          session={selectedSession}
          onSuccess={handleRescheduleSuccess}
        />
      )}

      <CancelBookingDialog
        isOpen={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
        onConfirm={handleCancelBooking}
        bookingName={booking?.parentName}
      />

      <AlertDialog open={!!cancelSessionId} onOpenChange={(open) => !open && setCancelSessionId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการยกเลิกนัดหมาย</AlertDialogTitle>
            <AlertDialogDescription>
              การยกเลิกนัดหมายทดลองเรียนนี้ไม่สามารถย้อนกลับได้ ต้องการดำเนินการต่อหรือไม่?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600"
              onClick={async () => {
                if (!cancelSessionId) return;
                try {
                  await cancelTrialSession(cancelSessionId, 'ยกเลิกโดย Admin');
                  toast.success('ยกเลิกนัดหมายสำเร็จ');
                  loadData();
                } catch (error) {
                  toast.error('เกิดข้อผิดพลาดในการยกเลิก');
                } finally {
                  setCancelSessionId(null);
                }
              }}
            >
              ยืนยันยกเลิก
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Student Confirmation */}
      <AlertDialog open={deleteStudentIndex !== null} onOpenChange={(open) => !open && setDeleteStudentIndex(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบนักเรียน</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบ &quot;{deleteStudentIndex !== null ? booking?.students[deleteStudentIndex]?.name : ''}&quot; ออกจากการจองนี้หรือไม่? การลบไม่สามารถย้อนกลับได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600"
              onClick={handleDeleteStudent}
            >
              ยืนยันลบ
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}