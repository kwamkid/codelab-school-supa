// app/(admin)/trial/page.tsx

'use client';

import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Pill, type PillTone } from '@/components/ui/pill';
import { SubjectBadge } from '@/components/ui/subject-badge';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { Tooltip } from '@/components/ui/tooltip';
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
import {
  TestTube,
  Plus,
  AlertCircle,
  Check,
  X,
  UserPlus,
  PhoneCall,
  CalendarCheck,
  FlaskConical,
  MoreHorizontal,
} from 'lucide-react';
import { CancelBookingDialog } from '@/components/trial/cancel-booking-dialog';
import { ContactNoteDialog } from '@/components/trial/contact-note-dialog';
import { ContactLogButton, useTrialContactSummary } from '@/components/trial/contact-log';
import { EnrolledAfterInfo, enrolledCoursesText, useTrialEnrolledAfter } from '@/components/trial/enrolled-after';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { thaiDateLabel } from '@/lib/format';
import { BookingActionButtons, BookingCardActions, BookingMoreMenu } from '@/components/trial/booking-action-buttons';
import { TrialBookingCards } from '@/components/trial/trial-booking-cards';
import { AppFab } from '@/components/layout/app-fab';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import { useRouter } from 'next/navigation';
import { TrialBooking } from '@/types/models';
import {
  getTrialBookings,
  getTrialBookingStats,
  deleteTrialBooking,
  cancelTrialBooking,
  updateBookingStatus
} from '@/lib/services/trial-bookings';
import { getActiveBranches } from '@/lib/services/branches';
import { getSubjects } from '@/lib/services/subjects';
import { getTeachers } from '@/lib/services/teachers';
import { formatDate, getShortDayName } from '@/lib/utils';
import { toast } from 'sonner';
import { useBranch } from '@/contexts/BranchContext';
import { usePageRefresh } from '@/hooks/usePageRefresh';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { SearchInput } from '@/components/ui/search-input';
import { SectionLoading } from '@/components/ui/loading';
import { StatusFilterTabs, type StatusFilterTab } from '@/components/ui/status-filter-tabs';
import TrialSessionDialog from '@/components/trial/trial-session-dialog';
import { MarkAttendedDialog } from '@/components/trial/mark-attended-dialog';
import { TrialFollowupList, type TrialFollowup } from '@/components/trial/trial-followup-list';
import { authFetch } from '@/lib/auth-fetch';
import { BranchBadge } from '@/components/ui/branch-badge';

const statusConfig = {
  new: { label: 'ใหม่', color: 'bg-blue-100 text-blue-700', icon: AlertCircle },
  contacted: { label: 'ติดต่อแล้ว', color: 'bg-yellow-100 text-yellow-700', icon: PhoneCall },
  scheduled: { label: 'นัดหมายแล้ว', color: 'bg-purple-100 text-purple-700', icon: CalendarCheck },
  completed: { label: 'เรียนแล้ว', color: 'bg-green-100 text-green-700', icon: Check },
  converted: { label: 'ลงทะเบียนแล้ว', color: 'bg-emerald-100 text-emerald-700', icon: UserPlus },
  cancelled: { label: 'ยกเลิก', color: 'bg-gray-100 text-gray-700', icon: X }
};

/** phone cards: same colours as statusConfig, as Pill tones */
const statusTone: Record<TrialBooking['status'], PillTone> = {
  new: 'blue', contacted: 'amber', scheduled: 'violet', completed: 'green', converted: 'emerald', cancelled: 'gray'
};

const sourceConfig = {
  online: { label: 'Online', tone: 'blue' as PillTone },
  walkin: { label: 'Walk-in', tone: 'green' as PillTone },
  phone: { label: 'โทรศัพท์', tone: 'violet' as PillTone }
};

/** createdAt arrives as Date, ISO string or an old Firestore-style timestamp */
function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === 'string') return new Date(value);
  const v = value as { toDate?: () => Date; seconds?: number } | null | undefined;
  return v?.toDate ? v.toDate()
    : v?.seconds ? new Date(v.seconds * 1000)
    : null;
}

const bookingCreatedAt = (booking: TrialBooking) => toDate(booking.createdAt);

// Cache key constants
const QUERY_KEYS = {
  trialBookings: (branchId?: string | null) => ['trialBookings', branchId],
  trialStats: (branchId?: string | null) => ['trialStats', branchId],
  branches: ['branches', 'active'],
  subjects: ['subjects', 'active'],
  teachers: ['teachers'],
};

export default function TrialBookingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isPhone = useIsAppShell();
  const { selectedBranchId, isAllBranches } = useBranch();
  
  const [searchTerm, setSearchTerm] = useState('');
  // Land on ใหม่ — leads needing first contact; 'ทั้งหมด' is the last tab
  const [selectedStatus, setSelectedStatus] = useState<string>('new');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [bookingToDelete, setBookingToDelete] = useState<TrialBooking | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [bookingToCancel, setBookingToCancel] = useState<TrialBooking | null>(null);
  const [contactDialogOpen, setContactDialogOpen] = useState(false);
  const { summary: contactSummary, reload: reloadContactSummary } = useTrialContactSummary();
  const { matches: enrolledMatches, reload: reloadEnrolled } = useTrialEnrolledAfter();
  usePageRefresh(() => Promise.all([reloadContactSummary(), reloadEnrolled()]));
  const confirm = useConfirm();

  // เรียนแล้ว + family enrolled after the trial → admin confirms the move to ลงทะเบียนแล้ว
  const handleConfirmEnrolled = async (booking: TrialBooking) => {
    const courses = enrolledMatches[booking.id] || [];
    const ok = await confirm({
      title: 'ยืนยันว่าลงคอร์สแล้ว?',
      description: `ครอบครัว ${booking.parentName} ลงคอร์สหลังวันทดลองแล้ว:\n${enrolledCoursesText(courses)}\n\nสถานะจะเปลี่ยนเป็น "ลงทะเบียนแล้ว"`,
    });
    if (!ok) return;
    try {
      await updateBookingStatus(booking.id, 'converted');
      toast.success('ย้ายเป็นลงทะเบียนแล้ว');
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialBookings(selectedBranchId) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialStats(selectedBranchId) });
      reloadEnrolled();
    } catch {
      toast.error('เปลี่ยนสถานะไม่สำเร็จ');
    }
  };
  const [bookingToContact, setBookingToContact] = useState<TrialBooking | null>(null);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [bookingToSchedule, setBookingToSchedule] = useState<TrialBooking | null>(null);
  const [attendedDialogOpen, setAttendedDialogOpen] = useState(false);
  const [bookingToMarkAttended, setBookingToMarkAttended] = useState<TrialBooking | null>(null);
  
  // Optimized queries with React Query
  // every booking incl. admin test rows ("ทดลองกรอกฟอร์ม"); `bookings` = real only (lists + counts)
  const { data: allBookings = [], isLoading: loadingBookings } = useQuery({
    queryKey: QUERY_KEYS.trialBookings(selectedBranchId),
    queryFn: () => getTrialBookings(selectedBranchId),
    staleTime: Infinity,
  });
  const bookings = useMemo(() => allBookings.filter(b => !b.isTest), [allBookings]);
  const testBookings = useMemo(() => allBookings.filter(b => b.isTest), [allBookings]);

  const { data: stats, isLoading: loadingStats } = useQuery({
    queryKey: QUERY_KEYS.trialStats(selectedBranchId),
    queryFn: () => getTrialBookingStats(selectedBranchId),
    staleTime: Infinity,
  });

  // แท็บ "ควรโทรตาม" — มาทดลองเรียนแล้วแต่ยังไม่สมัคร (RPC get_trial_followups)
  const [followupDays, setFollowupDays] = useState('120');
  const { data: followups = [], isLoading: loadingFollowups } = useQuery({
    queryKey: ['trialFollowups', selectedBranchId, followupDays],
    queryFn: async (): Promise<TrialFollowup[]> => {
      const qs = new URLSearchParams({ days: followupDays });
      if (selectedBranchId) qs.set('branchId', selectedBranchId);
      const res = await authFetch(`/api/admin/trial/followups?${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'โหลดรายชื่อไม่สำเร็จ');
      return json.rows;
    },
    staleTime: 60_000,
  });

  const { data: branches = [] } = useQuery({
    queryKey: QUERY_KEYS.branches,
    queryFn: getActiveBranches,
    staleTime: Infinity,
  });

  const { data: subjects = [] } = useQuery({
    queryKey: QUERY_KEYS.subjects,
    queryFn: async () => {
      const allSubjects = await getSubjects();
      return allSubjects.filter(s => s.isActive);
    },
    staleTime: Infinity,
  });

  const { data: teachers = [] } = useQuery({
    queryKey: QUERY_KEYS.teachers,
    queryFn: () => getTeachers(),
    staleTime: Infinity,
  });

  // Create lookup map for branches
  const branchesMap = useMemo(() => 
    new Map(branches.map(b => [b.id, b])), 
    [branches]
  );

  // Create lookup map for subjects
  const subjectsMap = useMemo(() => 
    new Map(subjects.map(s => [s.id, s])), 
    [subjects]
  );

  // Filter bookings with memoization
  const filteredBookings = useMemo(() => {
    // "ข้อมูลทดสอบ" = only the admin test bookings
    let filtered = selectedStatus === 'test' ? [...testBookings] : [...bookings];

    // Filter by status
    if (selectedStatus !== 'all' && selectedStatus !== 'test') {
      filtered = filtered.filter(b => b.status === selectedStatus);
    }

    // Filter by search term
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(b => 
        b.parentName.toLowerCase().includes(term) ||
        b.parentPhone.includes(term) ||
        b.students.some(s => s.name.toLowerCase().includes(term))
      );
    }

    return filtered;
  }, [bookings, testBookings, searchTerm, selectedStatus]);

  // Status counts with memoization
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: bookings.length,
      new: 0,
      contacted: 0,
      scheduled: 0,
      completed: 0,
      converted: 0,
      cancelled: 0
    };

    bookings.forEach(booking => {
      if (booking.status in counts) {
        counts[booking.status]++;
      }
    });

    return counts;
  }, [bookings]);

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
      <Pill tone={config.tone} size="xs">{config.label}</Pill>
    );
  };

  const getBranchBadge = (branchId?: string) => (
    <BranchBadge size="xs" branchId={branchId} name={branchId ? branchesMap.get(branchId)?.name : undefined} />
  );

  const handleDeleteClick = (booking: TrialBooking) => {
    setBookingToDelete(booking);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!bookingToDelete) return;

    setDeleting(true);
    try {
      await deleteTrialBooking(bookingToDelete.id);
      toast.success('ลบข้อมูลการจองเรียบร้อย');

      // Invalidate queries to refresh data
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialBookings(selectedBranchId) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialStats(selectedBranchId) });

      // Dispatch event to update sidebar badge
      window.dispatchEvent(new CustomEvent('trial-booking-changed'));
    } catch (error) {
      console.error('Error deleting booking:', error);
      toast.error('ไม่สามารถลบข้อมูลได้');
    } finally {
      setDeleting(false);
      setDeleteDialogOpen(false);
      setBookingToDelete(null);
    }
  };

  const handleContactClick = (booking: TrialBooking) => {
    setBookingToContact(booking);
    setContactDialogOpen(true);
  };

  const handleContactSuccess = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialBookings(selectedBranchId) });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialStats(selectedBranchId) });
    window.dispatchEvent(new CustomEvent('trial-booking-changed'));
  };

  const handleCancelClick = (booking: TrialBooking) => {
    setBookingToCancel(booking);
    setCancelDialogOpen(true);
  };

  const handleCancelConfirm = async (reason: string) => {
    if (!bookingToCancel) return;

    try {
      await cancelTrialBooking(bookingToCancel.id, reason);
      toast.success('ยกเลิกทดลองเรียนเรียบร้อย');

      // Invalidate queries to refresh data
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialBookings(selectedBranchId) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialStats(selectedBranchId) });

      // Dispatch event to update sidebar badge
      window.dispatchEvent(new CustomEvent('trial-booking-changed'));
    } catch (error) {
      console.error('Error cancelling booking:', error);
      toast.error('ไม่สามารถยกเลิกทดลองเรียนได้');
    } finally {
      setCancelDialogOpen(false);
      setBookingToCancel(null);
    }
  };

  const handleScheduleClick = (booking: TrialBooking) => {
    setBookingToSchedule(booking);
    setSessionModalOpen(true);
  };

  const handleMarkAttendedClick = (booking: TrialBooking) => {
    setBookingToMarkAttended(booking);
    setAttendedDialogOpen(true);
  };

  const handleMarkAttendedSuccess = () => {
    setAttendedDialogOpen(false);
    setBookingToMarkAttended(null);
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialBookings(selectedBranchId) });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialStats(selectedBranchId) });
    window.dispatchEvent(new CustomEvent('trial-booking-changed'));
  };

  const handleScheduleSuccess = () => {
    setSessionModalOpen(false);
    setBookingToSchedule(null);
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialBookings(selectedBranchId) });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trialStats(selectedBranchId) });
    window.dispatchEvent(new CustomEvent('trial-booking-changed'));
  };

  const subjectBadge = (subjectId: string) => {
    const subject = subjectsMap.get(subjectId);
    return subject ? <SubjectBadge key={subjectId} name={subject.name} color={subject.color} wrap /> : null;
  };

  // "ศ. 27 พ.ย. 69" — 2-digit year keeps the date column narrow
  const createdDateLabel = (booking: TrialBooking) => {
    const d = toDate(booking.createdAt);
    if (!d) return formatDate(booking.createdAt);
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return `${getShortDayName(d.getDay())} ${thaiDateLabel(ymd)}`;
  };

  const bookingActions = (booking: TrialBooking) => (
    <BookingActionButtons
      booking={booking}
      onContact={handleContactClick}
      onSchedule={handleScheduleClick}
      onMarkAttended={handleMarkAttendedClick}
      onCancel={handleCancelClick}
      onDelete={handleDeleteClick}
      onConfirmEnrolled={enrolledMatches[booking.id] ? handleConfirmEnrolled : undefined}
      leading={
        <ContactLogButton
          booking={booking}
          count={contactSummary[booking.id]?.count || 0}
          onAdded={reloadContactSummary}
        />
      }
    />
  );

  const bookingColumns: DataTableColumn<TrialBooking>[] = [
    {
      // booking channel rides under the time — saves a whole column so the table fits one screen
      key: 'createdAt', label: 'วันที่', defaultWidth: 120,
      sortValue: (b) => toDate(b.createdAt),
      render: (b) => (
        <div className="whitespace-nowrap text-gray-600">
          <div>{createdDateLabel(b)}</div>
          <div className="mt-1 flex items-center gap-1.5 text-sm text-gray-400">
            {formatDate(b.createdAt, 'time')}
            {getSourceBadge(b.source)}
          </div>
        </div>
      ),
    },
    ...(isAllBranches ? [{
      key: 'branch', label: 'สาขา', defaultWidth: 135,
      sortValue: (b: TrialBooking) => (b.branchId ? branchesMap.get(b.branchId)?.name || b.branchId : null),
      render: (b: TrialBooking) => getBranchBadge(b.branchId),
    }] : []),
    {
      key: 'parent', label: 'ผู้ปกครอง', alwaysVisible: true, defaultWidth: 185,
      sortValue: (b) => b.parentName,
      render: (b) => (
        <div className="min-w-0">
          <ParentInfo name={b.parentName} phone={b.parentPhone} size="sm" />
          {b.isTest && <Pill tone="amber" size="sm" className="mt-1">ทดสอบ</Pill>}
        </div>
      ),
    },
    {
      key: 'students', label: 'นักเรียน', defaultWidth: 200,
      sortValue: (b) => b.students[0]?.name,
      render: (b) => (
        <div className="space-y-2 min-w-0">
          {b.students.map((student, idx) => (
            <StudentInfo key={idx} student={student} show={['age', 'school', 'grade']} size="sm" />
          ))}
        </div>
      ),
    },
    {
      key: 'subjects', label: 'วิชา', defaultWidth: 130,
      sortValue: (b) => {
        const firstId = b.students.flatMap((s) => s.subjectInterests)[0];
        return firstId ? subjectsMap.get(firstId)?.name : null;
      },
      render: (b) => (
        <div className="space-y-1 min-w-0">
          {b.students.map((student, idx) => (
            <div key={idx} className="flex flex-wrap gap-1">
              {student.subjectInterests.map((subjectId) => {
                const subject = subjectsMap.get(subjectId);
                return subject ? (
                  <Tooltip key={subjectId} label={subject.name}>
                    <span className="inline-flex max-w-full">{subjectBadge(subjectId)}</span>
                  </Tooltip>
                ) : null;
              })}
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'status', label: 'สถานะ', defaultWidth: 110,
      sortValue: (b) => statusConfig[b.status]?.label,
      render: (b) => (
        <div>
          {getStatusBadge(b.status)}
          {b.status === 'completed' && enrolledMatches[b.id] && <EnrolledAfterInfo courses={enrolledMatches[b.id]} />}
        </div>
      ),
    },
    {
      key: 'actions', label: 'จัดการ', align: 'right', alwaysVisible: true, stopPropagation: true, sortable: false, defaultWidth: 190,
      render: (b) => bookingActions(b),
    },
  ];

  const emptyMessage = searchTerm ? 'ไม่พบข้อมูลที่ค้นหา' : 'ยังไม่มีการจองทดลองเรียน';

  const statusTabs: StatusFilterTab[] = [
    { value: 'new', label: 'ใหม่', count: statusCounts.new, activeBg: 'bg-blue-500', inactiveBg: 'bg-blue-50', inactiveLabel: 'text-blue-600', inactiveCount: 'text-blue-700', always: true },
    { value: 'contacted', label: 'ติดต่อแล้ว', count: statusCounts.contacted, activeBg: 'bg-yellow-400', inactiveBg: 'bg-yellow-50', inactiveLabel: 'text-yellow-600', inactiveCount: 'text-yellow-700', always: true },
    { value: 'scheduled', label: 'นัดหมายแล้ว', count: statusCounts.scheduled, activeBg: 'bg-purple-500', inactiveBg: 'bg-purple-50', inactiveLabel: 'text-purple-600', inactiveCount: 'text-purple-700', always: true },
    { value: 'followup', label: 'ควรโทรตาม', count: followups.length, activeBg: 'bg-red-500', inactiveBg: 'bg-red-50', inactiveLabel: 'text-red-600', inactiveCount: 'text-red-700', always: true },
    { value: 'completed', label: 'เรียนแล้ว', count: statusCounts.completed, activeBg: 'bg-green-500', inactiveBg: 'bg-green-50', inactiveLabel: 'text-green-600', inactiveCount: 'text-green-700', always: true },
    { value: 'converted', label: 'ลงทะเบียนแล้ว', count: statusCounts.converted, activeBg: 'bg-emerald-500', inactiveBg: 'bg-emerald-50', inactiveLabel: 'text-emerald-600', inactiveCount: 'text-emerald-700', always: true },
    { value: 'cancelled', label: 'ยกเลิก', count: statusCounts.cancelled, activeBg: 'bg-gray-500', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-500', inactiveCount: 'text-gray-600', always: true, separatorBefore: true },
    { value: 'all', label: 'ทั้งหมด', count: statusCounts.all, activeBg: 'bg-indigo-500', inactiveBg: 'bg-indigo-50', inactiveLabel: 'text-indigo-600', inactiveCount: 'text-indigo-700', always: true, separatorBefore: true },
    { value: 'test', label: 'ข้อมูลทดสอบ', count: testBookings.length, activeBg: 'bg-amber-500', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-600', inactiveCount: 'text-amber-700', separatorBefore: true },
  ];

  // phone chips: the booking's own statuses first; โทรตาม has its own bottom tab, so it comes last here
  const phoneTabs = [
    ...statusTabs.filter((t) => t.value !== 'followup' && (t.always || t.count > 0)),
    ...statusTabs.filter((t) => t.value === 'followup'),
  ];

  // Phone (below lg) — components/trial/trial-booking-cards.tsx
  const phoneCards = (
    <TrialBookingCards
      key={`${selectedStatus}|${searchTerm}`}
      bookings={filteredBookings}
      createdAt={bookingCreatedAt}
      subjects={subjectsMap}
      enrolled={enrolledMatches}
      showBranch={isAllBranches}
      source={(b) => <Pill tone={sourceConfig[b.source].tone} size="sm">{sourceConfig[b.source].label}</Pill>}
      status={selectedStatus === 'all' || selectedStatus === 'test' ? (b) => <Pill tone={statusTone[b.status]} size="sm">{statusConfig[b.status].label}</Pill> : undefined}
      menu={(b) => <BookingMoreMenu booking={b} onCancel={handleCancelClick} onDelete={handleDeleteClick} />}
      actions={(b) => (
        <BookingCardActions
          booking={b}
          onContact={handleContactClick}
          onSchedule={handleScheduleClick}
          onMarkAttended={handleMarkAttendedClick}
          onConfirmEnrolled={enrolledMatches[b.id] ? handleConfirmEnrolled : undefined}
          trailing={<ContactLogButton sheet booking={b} count={contactSummary[b.id]?.count || 0} onAdded={reloadContactSummary} />}
        />
      )}
      emptyMessage={emptyMessage}
    />
  );

  // Loading state
  const isLoading = loadingBookings || loadingStats;

  if (isLoading) {
    return <SectionLoading />;
  }

  return (
    <div className="space-y-4 lg:space-y-6">
      {isPhone ? (
        /* title + branch are in the app top bar (menu item `phoneTitle`) */
        <div className="app-chips" role="group" aria-label="กรองตามสถานะ">
          {phoneTabs.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={selectedStatus === t.value}
              onClick={() => setSelectedStatus(t.value)}
              className="app-chip m-pressable"
            >
              {t.label} <span className="num">{t.count}</span>
            </button>
          ))}
        </div>
      ) : (
        <>
          {/* Header */}
          <PageHeader
            title="ทดลองเรียน"
            className="mb-0"
            description="จัดการการจองทดลองเรียนทั้งหมด"
            action={
              <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
                <Button variant="outline" onClick={() => router.push('/trial/test')}>
                  <FlaskConical className="h-4 w-4 mr-2" />
                  ทดลองกรอกฟอร์ม
                </Button>
                <Button 
                  onClick={() => router.push('/trial/new')}
                  className="bg-red-500 hover:bg-red-600"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  จองทดลองเรียน
                </Button>
              </PermissionGuard>
            }
          />

          {/* Status filter — shared component (dropdown on mobile, cards on sm+) */}
          <StatusFilterTabs
            value={selectedStatus}
            onChange={setSelectedStatus}
            tabs={statusTabs}
          />
        </>
      )}

      {/* Search */}
      <div className="flex items-center gap-2">
        <SearchInput
          placeholder={isPhone ? 'ค้นหานักเรียน ผู้ปกครอง เบอร์โทร' : 'ค้นหาชื่อผู้ปกครอง, นักเรียน หรือเบอร์โทร...'}
          value={searchTerm}
          onChange={setSearchTerm}
          className={isPhone ? 'app-search min-w-0 flex-1' : 'flex-1'}
        />
        {isPhone && (
          <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="ตัวเลือกเพิ่มเติม"><MoreHorizontal className="size-5" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="min-h-11 text-base" onSelect={() => router.push('/trial/test')}>
                  <FlaskConical className="mr-2 size-5" />ทดลองกรอกฟอร์ม
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </PermissionGuard>
        )}
      </div>

      {selectedStatus === 'followup' ? (
        <TrialFollowupList
          rows={followups}
          loading={loadingFollowups}
          days={followupDays}
          onDaysChange={setFollowupDays}
          searchTerm={searchTerm}
          showBranch={isAllBranches}
        />
      ) : isPhone ? phoneCards : (
        <DataTable
          storageKey="trial-bookings-v3"
          fitWidth
          columns={bookingColumns}
          data={filteredBookings}
          getRowId={(b) => b.id}
          onRowClick={(b) => router.push(`/trial/${b.id}`)}
          pageSize={20}
          emptyIcon={TestTube}
          emptyMessage={emptyMessage}
        />
      )}

      {isPhone && (
        <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
          {/* room for the button under the last card */}
          <div className="h-12" aria-hidden />
          <AppFab href="/trial/new" icon={Plus} label="จองทดลอง" />
        </PermissionGuard>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบข้อมูล</AlertDialogTitle>
            <AlertDialogDescription>
              คุณต้องการลบข้อมูลการจองของ {bookingToDelete?.parentName} ใช่หรือไม่?
              <br />
              การดำเนินการนี้ไม่สามารถย้อนกลับได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleting ? 'กำลังลบ...' : 'ลบข้อมูล'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Contact Note Dialog */}
      <ContactNoteDialog
        isOpen={contactDialogOpen}
        onClose={() => {
          setContactDialogOpen(false);
          setBookingToContact(null);
        }}
        booking={bookingToContact}
        onSuccess={handleContactSuccess}
      />

      {/* Cancel Booking Dialog */}
      <CancelBookingDialog
        isOpen={cancelDialogOpen}
        onClose={() => {
          setCancelDialogOpen(false);
          setBookingToCancel(null);
        }}
        onConfirm={handleCancelConfirm}
        bookingName={bookingToCancel?.parentName}
      />

      {/* Trial Session Dialog (นัดหมาย from list) */}
      {bookingToSchedule && (
        <TrialSessionDialog
          isOpen={sessionModalOpen}
          onClose={() => {
            setSessionModalOpen(false);
            setBookingToSchedule(null);
          }}
          bookingId={bookingToSchedule.id}
          students={bookingToSchedule.students}
          subjects={subjects}
          teachers={teachers}
          branches={branches}
          onSuccess={handleScheduleSuccess}
        />
      )}

      {/* Mark Attended Dialog */}
      <MarkAttendedDialog
        isOpen={attendedDialogOpen}
        onClose={() => {
          setAttendedDialogOpen(false);
          setBookingToMarkAttended(null);
        }}
        booking={bookingToMarkAttended}
        subjectsMap={subjectsMap}
        onSuccess={handleMarkAttendedSuccess}
      />
    </div>
  );
}