import { Enrollment, Class } from '@/types/models';
import { getClient } from '@/lib/supabase/client';
import { getClassSchedules, fixEnrolledCount } from './classes';
import { createMakeupRequest, getMakeupClassesByStudent, cancelMakeupClass } from './makeup';
import { getClass } from './classes';
import { adminMutation } from '@/lib/admin-mutation';
import { authFetch } from '@/lib/auth-fetch';

const TABLE_NAME = 'enrollments';

// ============================================
// Database Row Interface (snake_case)
// ============================================
interface EnrollmentRow {
  id: string;
  student_id: string;
  class_id: string;
  parent_id: string;
  branch_id: string;
  enrolled_at: string;
  status: 'active' | 'completed' | 'dropped' | 'transferred';
  original_price: number;
  discount: number;
  discount_type: 'percentage' | 'fixed';
  final_price: number;
  promotion_code: string | null;
  payment_method: string;
  payment_type: string;
  payment_status: string;
  paid_amount: number;
  paid_date: string | null;
  receipt_number: string | null;
  transferred_from: string | null;
  dropped_reason: string | null;
}

// ============================================
// Mapping Functions
// ============================================
function mapToEnrollment(row: EnrollmentRow): Enrollment {
  return {
    id: row.id,
    studentId: row.student_id,
    classId: row.class_id,
    parentId: row.parent_id,
    branchId: row.branch_id,
    enrolledAt: new Date(row.enrolled_at),
    status: row.status,
    pricing: {
      originalPrice: row.original_price,
      discount: row.discount,
      discountType: row.discount_type,
      finalPrice: row.final_price,
      promotionCode: row.promotion_code || undefined,
    },
    payment: {
      method: (row.payment_method || 'cash') as Enrollment['payment']['method'],
      type: (row.payment_type || 'full') as Enrollment['payment']['type'],
      status: (row.payment_status || 'pending') as Enrollment['payment']['status'],
      paidAmount: row.paid_amount,
      paidDate: row.paid_date ? new Date(row.paid_date) : undefined,
      receiptNumber: row.receipt_number || undefined,
    },
    transferredFrom: row.transferred_from || undefined,
    droppedReason: row.dropped_reason || undefined,
  };
}

// ============================================
// Query Options Interface
// ============================================
export interface EnrollmentQueryOptions {
  branchId?: string | null;
  status?: string;
  paymentStatus?: string;
  limit?: number;
  offset?: number;
  orderByField?: 'enrolledAt' | 'createdAt';
  orderDirection?: 'asc' | 'desc';
}

export interface PaginatedEnrollments {
  enrollments: Enrollment[];
  hasMore: boolean;
  total?: number;
}

// ============================================
// Get Enrollments with Pagination
// ============================================
export async function getEnrollmentsPaginated(
  options: EnrollmentQueryOptions = {}
): Promise<PaginatedEnrollments> {
  try {
    const {
      branchId,
      status,
      paymentStatus,
      limit: pageSize = 20,
      offset = 0,
      orderByField = 'enrolledAt',
      orderDirection = 'desc'
    } = options;

    const supabase = getClient();

    // Build query
    let query = supabase
      .from(TABLE_NAME)
      .select('*', { count: 'exact' });

    // Branch filter
    if (branchId) {
      query = query.eq('branch_id', branchId);
    }

    // Status filter
    if (status && status !== 'all') {
      query = query.eq('status', status as any);
    }

    // Payment status filter
    if (paymentStatus && paymentStatus !== 'all') {
      query = query.eq('payment_status', paymentStatus as any);
      // a cancelled row keeps its old payment status — it owes nothing and the tab counts leave it out
      if (!status || status === 'all') query = query.neq('status', 'dropped' as any);
    }

    // Order by
    const orderField = orderByField === 'enrolledAt' ? 'enrolled_at' : 'created_at';
    query = query.order(orderField, { ascending: orderDirection === 'asc' });

    // Pagination - get limit + 1 to check if there's more
    query = query.range(offset, offset + pageSize);

    const { data, error, count } = await query;

    if (error) throw error;

    const enrollments = (data || []).map((row: any) => mapToEnrollment(row as EnrollmentRow));
    const hasMore = enrollments.length > pageSize;

    return {
      enrollments: hasMore ? enrollments.slice(0, pageSize) : enrollments,
      hasMore,
      total: count || 0
    };
  } catch (error) {
    console.error('Error getting enrollments paginated:', error);
    throw error;
  }
}

// ============================================
// Get Enrollment Stats
// ============================================
export interface EnrollmentStats {
  total: number;
  active: number;
  completed: number;
  dropped: number;
  totalRevenue: number;
  pendingPayments: number;
  pendingAmount: number;
  partialRemainingAmount: number;
  partialPaidAmount: number;
  pendingCount: number;
  partialCount: number;
  paidCount: number;
}

export async function getEnrollmentStats(branchId?: string | null): Promise<EnrollmentStats> {
  const emptyStats: EnrollmentStats = {
    total: 0, active: 0, completed: 0, dropped: 0,
    totalRevenue: 0, pendingPayments: 0, pendingAmount: 0,
    partialRemainingAmount: 0, partialPaidAmount: 0,
    pendingCount: 0, partialCount: 0, paidCount: 0
  };

  try {
    const supabase = getClient();

    // Use RPC to compute stats server-side (returns 1 JSON instead of all rows)
    const { data, error } = await (supabase.rpc as any)('get_enrollment_stats', {
      p_branch_id: branchId || null,
    });

    if (error) throw error;
    if (!data) return emptyStats;

    return {
      total: data.total || 0,
      active: data.active || 0,
      completed: data.completed || 0,
      dropped: data.dropped || 0,
      totalRevenue: data.totalRevenue || 0,
      pendingPayments: data.pendingPayments || 0,
      pendingAmount: data.pendingAmount || 0,
      partialRemainingAmount: data.partialRemainingAmount || 0,
      partialPaidAmount: data.partialPaidAmount || 0,
      pendingCount: data.pendingCount || 0,
      partialCount: data.partialCount || 0,
      paidCount: data.paidCount || 0,
    };
  } catch (error) {
    console.error('Error getting enrollment stats:', error);
    return emptyStats;
  }
}

// ============================================
// Get all enrollments (Legacy - for search fallback)
// ============================================
export async function getEnrollments(branchId?: string | null): Promise<Enrollment[]> {
  try {
    const supabase = getClient();

    let query = supabase
      .from(TABLE_NAME)
      .select('*')
      .order('enrolled_at', { ascending: false });

    if (branchId) {
      query = query.eq('branch_id', branchId);
    }

    const { data, error } = await query;

    if (error) throw error;

    return (data || []).map((row: any) => mapToEnrollment(row as EnrollmentRow));
  } catch (error) {
    console.error('Error getting enrollments:', error);
    throw error;
  }
}

// ============================================
// Get enrollments by class
// ============================================
export async function getEnrollmentsByClass(classId: string): Promise<Enrollment[]> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('*')
      .eq('class_id', classId)
      .in('status', ['active', 'completed', 'paused'])
      .order('enrolled_at', { ascending: true });

    if (error) throw error;

    return (data || []).map((row: any) => mapToEnrollment(row as EnrollmentRow));
  } catch (error) {
    console.error('Error getting enrollments by class:', error);
    throw error;
  }
}

// ============================================
// Get enrollment count by class (lightweight - no data transfer)
// ============================================
export async function getEnrollmentCountByClass(classId: string): Promise<number> {
  try {
    const supabase = getClient();

    const { count, error } = await supabase
      .from(TABLE_NAME)
      .select('id', { count: 'exact', head: true })
      .eq('class_id', classId)
      .in('status', ['active', 'completed']);

    if (error) throw error;

    return count || 0;
  } catch (error) {
    console.error('Error getting enrollment count by class:', error);
    return 0;
  }
}

// ============================================
// Get enrollments by student
// ============================================
export async function getEnrollmentsByStudent(studentId: string): Promise<Enrollment[]> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('*')
      .eq('student_id', studentId)
      .in('status', ['active', 'completed'])
      .order('enrolled_at', { ascending: false });

    if (error) throw error;

    // Get transfer history for each enrollment
    const enrollments = await Promise.all(
      (data || []).map(async (row: any) => {
        const enrollment = mapToEnrollment(row as EnrollmentRow);

        // Fetch transfer history
        const transferHistory = await getEnrollmentTransferHistory(enrollment.id);
        if (transferHistory.length > 0) {
          enrollment.transferHistory = transferHistory;
        }

        return enrollment;
      })
    );

    return enrollments;
  } catch (error) {
    console.error('Error getting enrollments by student:', error);
    return [];
  }
}

// ============================================
// Get enrollments by parent
// ============================================
export async function getEnrollmentsByParent(parentId: string): Promise<Enrollment[]> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('*')
      .eq('parent_id', parentId)
      .order('enrolled_at', { ascending: false });

    if (error) throw error;

    return (data || []).map((row: any) => mapToEnrollment(row as EnrollmentRow));
  } catch (error) {
    console.error('Error getting enrollments by parent:', error);
    throw error;
  }
}

// ============================================
// Get enrollments by branch
// ============================================
export async function getEnrollmentsByBranch(branchId: string): Promise<Enrollment[]> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('*')
      .eq('branch_id', branchId)
      .order('enrolled_at', { ascending: false });

    if (error) throw error;

    return (data || []).map((row: any) => mapToEnrollment(row as EnrollmentRow));
  } catch (error) {
    console.error('Error getting enrollments by branch:', error);
    return [];
  }
}

// ============================================
// Get single enrollment
// ============================================
export async function getEnrollment(id: string): Promise<Enrollment | null> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    if (!data) return null;

    return mapToEnrollment(data as EnrollmentRow);
  } catch (error) {
    console.error('Error getting enrollment:', error);
    throw error;
  }
}

// ============================================
// Check if student is already enrolled in class
// ============================================
export async function checkDuplicateEnrollment(
  studentId: string,
  classId: string
): Promise<boolean> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('id, status')
      .eq('student_id', studentId)
      .eq('class_id', classId)
      .in('status', ['active', 'completed']);

    if (error) throw error;

    return (data || []).length > 0;
  } catch (error) {
    console.error('Error checking duplicate enrollment:', error);
    throw error;
  }
}

// ============================================
// Create new enrollment with atomic update
// ============================================
export async function createEnrollment(
  enrollmentData: Omit<Enrollment, 'id' | 'enrolledAt'>
): Promise<string> {
  try {
    // A ฿0 enrollment (free/summer-camp/trial) has nothing to pay → it's paid by
    // definition. Otherwise it lingers as "รอชำระ" forever and inflates the stats.
    const isFree = (enrollmentData.pricing.finalPrice ?? 0) === 0;
    const paymentStatus = isFree ? 'paid' : enrollmentData.payment.status;

    // Prepare enrollment data
    const insertData: any = {
      student_id: enrollmentData.studentId,
      class_id: enrollmentData.classId,
      parent_id: enrollmentData.parentId,
      branch_id: enrollmentData.branchId,
      status: enrollmentData.status,
      original_price: enrollmentData.pricing.originalPrice,
      discount: enrollmentData.pricing.discount,
      discount_type: enrollmentData.pricing.discountType,
      final_price: enrollmentData.pricing.finalPrice,
      payment_method: enrollmentData.payment.method,
      payment_type: enrollmentData.payment.type || 'full',
      payment_status: paymentStatus,
      paid_amount: enrollmentData.payment.paidAmount,
    };

    // Optional fields
    if (enrollmentData.pricing.promotionCode) {
      insertData.promotion_code = enrollmentData.pricing.promotionCode;
    }
    if (enrollmentData.payment.paidDate) {
      insertData.paid_date = enrollmentData.payment.paidDate.toISOString();
    }
    if (enrollmentData.payment.receiptNumber) {
      insertData.receipt_number = enrollmentData.payment.receiptNumber;
    }
    if (enrollmentData.transferredFrom) {
      insertData.transferred_from = enrollmentData.transferredFrom;
    }

    // Insert enrollment
    const result = await adminMutation({
      table: 'enrollments',
      operation: 'insert',
      data: insertData,
      options: { select: true, single: true }
    });

    if (!result) throw new Error('No data returned from insert');
    const enrollmentId = result.id;

    // Sync enrolled count from actual enrollments (avoids double-count from race conditions)
    const currentCount = await getEnrollmentCountByClass(enrollmentData.classId);
    await fixEnrolledCount(enrollmentData.classId, currentCount);

    // Create makeup requests for missed sessions
    await createMakeupForMissedSessions(
      enrollmentId,
      enrollmentData.classId,
      enrollmentData.studentId,
      enrollmentData.parentId
    );

    return enrollmentId;
  } catch (error) {
    console.error('Error creating enrollment:', error);
    throw error;
  }
}

async function createMakeupForMissedSessions(
  enrollmentId: string,
  classId: string,
  studentId: string,
  parentId: string
): Promise<void> {
  try {
    const classData = await getClass(classId);
    if (!classData) return;

    const schedules = await getClassSchedules(classId);

    const now = new Date();
    const missedSchedules = schedules.filter(schedule => {
      const sessionDate = new Date(schedule.sessionDate);
      const [hours, minutes] = classData.endTime.split(':').map(Number);
      sessionDate.setHours(hours, minutes, 0, 0);

      return sessionDate < now &&
             schedule.status !== 'cancelled' &&
             schedule.status !== 'rescheduled';
    });

    for (const schedule of missedSchedules) {
      try {
        await createMakeupRequest({
          type: 'ad-hoc',
          originalClassId: classId,
          originalScheduleId: schedule.id,
          studentId: studentId,
          parentId: parentId,
          requestDate: new Date(),
          requestedBy: parentId,
          reason: 'สมัครเรียนหลังจากคลาสเริ่มแล้ว',
          status: 'pending',
          countsTowardQuota: false, // enrollment catch-up, not a leave
          originalSessionNumber: schedule.sessionNumber,
          originalSessionDate: schedule.sessionDate
        });

        console.log(`Created makeup request for session ${schedule.sessionNumber}`);
      } catch (error) {
        console.error(`Error creating makeup for session ${schedule.sessionNumber}:`, error);
      }
    }

    if (missedSchedules.length > 0) {
      console.log(`Created ${missedSchedules.length} makeup requests for enrollment ${enrollmentId}`);

      const { getStudent } = await import('./parents');
      const studentInfo = await getStudent(parentId, studentId);

      if (studentInfo && classData) {
        const { notifyAdminNewMakeup } = await import('./notifications');
        await notifyAdminNewMakeup(
          studentInfo.nickname || studentInfo.name,
          classData.name,
          missedSchedules.length
        );
      }
    }
  } catch (error) {
    console.error('Error creating makeup for missed sessions:', error);
  }
}

// ============================================
// Update enrollment
// ============================================
export async function updateEnrollment(
  id: string,
  enrollmentData: Partial<Enrollment>
): Promise<void> {
  try {
    const updateData: any = {};

    // Status
    if (enrollmentData.status !== undefined) {
      updateData.status = enrollmentData.status;
    }

    // Pricing fields
    if (enrollmentData.pricing) {
      if (enrollmentData.pricing.originalPrice !== undefined) {
        updateData.original_price = enrollmentData.pricing.originalPrice;
      }
      if (enrollmentData.pricing.discount !== undefined) {
        updateData.discount = enrollmentData.pricing.discount;
      }
      if (enrollmentData.pricing.discountType !== undefined) {
        updateData.discount_type = enrollmentData.pricing.discountType;
      }
      if (enrollmentData.pricing.finalPrice !== undefined) {
        updateData.final_price = enrollmentData.pricing.finalPrice;
      }
      if (enrollmentData.pricing.promotionCode !== undefined) {
        updateData.promotion_code = enrollmentData.pricing.promotionCode || null;
      }
    }

    // Payment fields
    if (enrollmentData.payment) {
      if (enrollmentData.payment.method !== undefined) {
        updateData.payment_method = enrollmentData.payment.method;
      }
      if (enrollmentData.payment.status !== undefined) {
        updateData.payment_status = enrollmentData.payment.status;
      }
      if (enrollmentData.payment.paidAmount !== undefined) {
        updateData.paid_amount = enrollmentData.payment.paidAmount;
      }
      if (enrollmentData.payment.paidDate !== undefined) {
        updateData.paid_date = enrollmentData.payment.paidDate
          ? enrollmentData.payment.paidDate.toISOString()
          : null;
      }
      if (enrollmentData.payment.receiptNumber !== undefined) {
        updateData.receipt_number = enrollmentData.payment.receiptNumber || null;
      }
    }

    // Other fields
    if (enrollmentData.droppedReason !== undefined) {
      updateData.dropped_reason = enrollmentData.droppedReason || null;
    }

    if (Object.keys(updateData).length === 0) {
      return;
    }

    await adminMutation({
      table: 'enrollments',
      operation: 'update',
      data: updateData,
      match: { id }
    });

    // Fire-and-forget: notify FB audience sync when status changes to completed/dropped
    if (enrollmentData.status === 'completed' || enrollmentData.status === 'dropped') {
      authFetch('/api/fb/enrollment-status-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enrollmentId: id, newStatus: enrollmentData.status }),
      }).catch(() => {})
    }
  } catch (error) {
    console.error('Error updating enrollment:', error);
    throw error;
  }
}

// ============================================
// Cancel enrollment
// ============================================
export async function cancelEnrollment(
  id: string,
  reason: string
): Promise<void> {
  try {
    const enrollment = await getEnrollment(id);
    if (!enrollment) throw new Error('Enrollment not found');

    // Update enrollment status
    await adminMutation({
      table: 'enrollments',
      operation: 'update',
      data: {
        status: 'dropped',
        dropped_reason: reason
      },
      match: { id }
    });

    // Sync enrolled count from actual enrollments
    const currentCount = await getEnrollmentCountByClass(enrollment.classId);
    await fixEnrolledCount(enrollment.classId, currentCount);

    // Cancel all pending/scheduled makeup classes for this student+class
    try {
      const studentMakeups = await getMakeupClassesByStudent(enrollment.studentId);
      const classRelatedMakeups = studentMakeups.filter(
        m => m.originalClassId === enrollment.classId &&
             (m.status === 'pending' || m.status === 'scheduled')
      );
      for (const makeup of classRelatedMakeups) {
        await cancelMakeupClass(makeup.id, `ยกเลิกอัตโนมัติ - ยกเลิกลงทะเบียน: ${reason}`, 'system');
      }
      if (classRelatedMakeups.length > 0) {
        console.log(`Cancelled ${classRelatedMakeups.length} makeup classes for dropped enrollment ${id}`);
      }
    } catch (makeupError) {
      console.error('Error cleaning up makeup classes:', makeupError);
      // Don't throw - enrollment cancellation should still succeed
    }

    // Fire-and-forget: notify FB audience sync
    authFetch('/api/fb/enrollment-status-change', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: id, newStatus: 'dropped' }),
    }).catch(() => {})
  } catch (error) {
    console.error('Error canceling enrollment:', error);
    throw error;
  }
}

// ============================================
// Pause / Resume an enrollment (temporary freeze)
// ============================================
//
// "Pause" = student temporarily stops attending (travel, camp, etc.) and the
// sessions they will miss from `pauseFrom` onward become makeup credits. The
// enrollment goes to status 'paused' so it's distinct from 'dropped' (permanent).
// "Resume" just flips status back to 'active' — the makeup credits stay (pending).

export async function pauseEnrollment(
  id: string,
  pauseFrom: Date,
  reason: string,
  requestedBy: string
): Promise<{ makeupsCreated: number }> {
  const enrollment = await getEnrollment(id);
  if (!enrollment) throw new Error('Enrollment not found');

  // 1. Mark the enrollment paused (reason carries the note + pause date).
  await adminMutation({
    table: 'enrollments',
    operation: 'update',
    data: { status: 'paused', dropped_reason: reason },
    match: { id },
  });

  // 2. For every session from pauseFrom onward (sessions the student will miss),
  //    create a makeup credit + mark that session's attendance as 'leave'.
  const classData = await getClass(enrollment.classId);
  let makeupsCreated = 0;
  if (classData) {
    const schedules = await getClassSchedules(enrollment.classId);
    const from = new Date(pauseFrom);
    from.setHours(0, 0, 0, 0);

    const missed = schedules.filter((s) => {
      const d = new Date(s.sessionDate);
      d.setHours(0, 0, 0, 0);
      return d >= from && s.status !== 'cancelled' && s.status !== 'rescheduled';
    });

    for (const schedule of missed) {
      try {
        await createMakeupRequest({
          type: 'ad-hoc',
          originalClassId: enrollment.classId,
          originalScheduleId: schedule.id,
          studentId: enrollment.studentId,
          parentId: enrollment.parentId,
          requestDate: new Date(),
          requestedBy,
          reason,
          status: 'pending',
          countsTowardQuota: false, // class/enrollment pause, not a leave
          originalSessionNumber: schedule.sessionNumber,
          originalSessionDate: schedule.sessionDate,
        });
        makeupsCreated++;
      } catch (error) {
        // Skip sessions that already have a makeup (createMakeupRequest throws on dup).
        console.error(`Pause: skip session ${schedule.sessionNumber}:`, error);
      }
    }
  }

  // 3. Enrolled count reflects only active students.
  const currentCount = await getEnrollmentCountByClass(enrollment.classId);
  await fixEnrolledCount(enrollment.classId, currentCount);

  return { makeupsCreated };
}

export async function resumeEnrollment(id: string): Promise<void> {
  const enrollment = await getEnrollment(id);
  if (!enrollment) throw new Error('Enrollment not found');

  await adminMutation({
    table: 'enrollments',
    operation: 'update',
    data: { status: 'active', dropped_reason: null },
    match: { id },
  });

  const currentCount = await getEnrollmentCountByClass(enrollment.classId);
  await fixEnrolledCount(enrollment.classId, currentCount);
}

// ============================================
// Check available seats in class
// ============================================
export async function checkAvailableSeats(classId: string): Promise<{
  available: boolean;
  currentEnrolled: number;
  maxStudents: number;
  availableSeats: number;
}> {
  try {
    const classData = await getClass(classId);
    if (!classData) throw new Error('Class not found');

    // Count actual enrollments instead of trusting cached enrolled_count
    const actualCount = await getEnrollmentCountByClass(classId);

    // Auto-fix cached counter if it drifted
    if (actualCount !== classData.enrolledCount) {
      console.warn(`[checkAvailableSeats] enrolled_count mismatch for class ${classId}: cached=${classData.enrolledCount}, actual=${actualCount}. Auto-fixing.`);
      await fixEnrolledCount(classId, actualCount);
    }

    const availableSeats = classData.maxStudents - actualCount;

    return {
      available: availableSeats > 0,
      currentEnrolled: actualCount,
      maxStudents: classData.maxStudents,
      availableSeats: Math.max(0, availableSeats)
    };
  } catch (error) {
    console.error('Error checking available seats:', error);
    return {
      available: false,
      currentEnrolled: 0,
      maxStudents: 0,
      availableSeats: 0
    };
  }
}

// ============================================
// Transfer enrollment to another class
// ============================================
export async function transferEnrollment(
  enrollmentId: string,
  newClassId: string,
  reason?: string
): Promise<void> {
  try {
    const enrollment = await getEnrollment(enrollmentId);
    if (!enrollment) throw new Error('Enrollment not found');

    // Create transfer history record
    await adminMutation({
      table: 'enrollment_transfer_history',
      operation: 'insert',
      data: {
        enrollment_id: enrollmentId,
        from_class_id: enrollment.classId,
        to_class_id: newClassId,
        reason: reason || 'Admin transfer'
      }
    });

    // Update enrollment
    await adminMutation({
      table: 'enrollments',
      operation: 'update',
      data: {
        class_id: newClassId,
        status: 'active'
      },
      match: { id: enrollmentId }
    });

    // Sync enrolled counts from actual enrollments for both classes
    const [oldCount, newCount] = await Promise.all([
      getEnrollmentCountByClass(enrollment.classId),
      getEnrollmentCountByClass(newClassId),
    ]);
    await Promise.all([
      fixEnrolledCount(enrollment.classId, oldCount),
      fixEnrolledCount(newClassId, newCount),
    ]);
  } catch (error) {
    console.error('Error transferring enrollment:', error);
    throw error;
  }
}

// ============================================
// Get classes available for transfer
// ============================================
export async function getAvailableClassesForTransfer(
  studentId: string,
  currentClassId: string,
  studentAge: number
): Promise<{
  eligibleClasses: Class[];
  allClasses: Class[];
}> {
  try {
    const { getClasses } = await import('./classes');
    const { getSubjects } = await import('./subjects');

    const [allClasses, subjects] = await Promise.all([
      getClasses(),
      getSubjects()
    ]);

    const subjectMap = new Map(subjects.map(s => [s.id, s]));

    // จบแล้ว/ยกเลิก ย้ายเข้าไปไม่ได้อยู่แล้ว — ตัดออกให้รายการสั้นลง
    // (draft/published/started ยังเลือกได้เหมือนเดิม)
    const availableClasses = allClasses.filter(cls => {
      if (cls.id === currentClassId) return false;
      if (cls.status === 'completed' || cls.status === 'cancelled') return false;
      return true;
    });

    const eligibleClasses = availableClasses.filter(cls => {
      const subject = subjectMap.get(cls.subjectId);
      if (!subject) return false;

      return studentAge >= subject.ageRange.min &&
             studentAge <= subject.ageRange.max;
    });

    const enrichClasses = (classes: Class[]) =>
      classes.map(cls => ({
        ...cls,
        subject: subjectMap.get(cls.subjectId)
      }));

    return {
      eligibleClasses: enrichClasses(eligibleClasses),
      allClasses: enrichClasses(availableClasses)
    };
  } catch (error) {
    console.error('Error getting available classes:', error);
    return {
      eligibleClasses: [],
      allClasses: []
    };
  }
}

// ============================================
// Get transfer history for enrollment
// ============================================
export async function getEnrollmentTransferHistory(
  enrollmentId: string
): Promise<Array<{
  fromClassId: string;
  toClassId: string;
  transferredAt: Date;
  reason: string;
}>> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from('enrollment_transfer_history')
      .select('*')
      .eq('enrollment_id', enrollmentId)
      .order('transferred_at', { ascending: true });

    if (error) throw error;

    return (data || []).map((row: any) => ({
      fromClassId: row.from_class_id,
      toClassId: row.to_class_id,
      transferredAt: new Date(row.transferred_at),
      reason: row.reason || ''
    }));
  } catch (error) {
    console.error('Error getting transfer history:', error);
    return [];
  }
}

// ============================================
// Delete enrollment completely - Uses API route to bypass RLS restrictions
// ============================================
export async function deleteEnrollment(
  enrollmentId: string
): Promise<void> {
  try {
    const response = await authFetch(`/api/admin/enrollments/${enrollmentId}`, {
      method: 'DELETE',
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to delete enrollment');
    }
  } catch (error) {
    console.error('Error deleting enrollment:', error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Students list (/students): each student's classes in one read — class, subject,
// start/end, class status, enrollment status. Paged past PostgREST's 1,000-row cap.
export interface StudentClassRow {
  enrollmentId: string
  studentId: string
  enrollmentStatus: string
  classId: string
  classCode: string
  classStatus: string
  startDate: string | null
  endDate: string | null
  subjectId: string | null
  subjectName: string
  subjectColor: string | null
}

export async function getStudentClassRows(): Promise<StudentClassRow[]> {
  const supabase = getClient()
  const PAGE = 1000
  const out: StudentClassRow[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await (supabase as any)
      .from('enrollments')
      .select('id, student_id, status, classes!enrollments_class_id_fkey(id, name, status, start_date, end_date, subject_id, subjects(name, color))')
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) throw error
    for (const r of data || []) {
      const c = r.classes
      if (!c) continue
      out.push({
        enrollmentId: r.id,
        studentId: r.student_id,
        enrollmentStatus: r.status,
        classId: c.id,
        classCode: c.name,
        classStatus: c.status,
        startDate: c.start_date ? String(c.start_date).slice(0, 10) : null,
        endDate: c.end_date ? String(c.end_date).slice(0, 10) : null,
        subjectId: c.subject_id ?? null,
        subjectName: c.subjects?.name?.trim() || c.name,
        subjectColor: c.subjects?.color ?? null,
      })
    }
    if (!data || data.length < PAGE) break
  }
  return out
}
