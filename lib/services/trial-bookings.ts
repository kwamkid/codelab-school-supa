// lib/services/trial-bookings.ts

import { getClient } from '@/lib/supabase/client';
import { adminMutation } from '@/lib/admin-mutation';
import { TrialBooking, TrialSession } from '@/types/models';
import { checkParentPhoneExists } from './parents';
import { authFetch } from '@/lib/auth-fetch';

// ==================== Trial Bookings ====================

// Get all trial bookings
export async function getTrialBookings(branchId?: string | null): Promise<TrialBooking[]> {
  try {
    const supabase = getClient();

    let query = supabase
      .from('trial_bookings')
      .select(`
        *,
        trial_booking_students (
          id,
          name,
          school_name,
          grade_level,
          birthdate,
          subject_interests
        )
      `)
      .order('created_at', { ascending: false });

    if (branchId) {
      query = query.eq('branch_id', branchId);
    }

    const { data, error } = await query;

    if (error) throw error;

    return (data || []).map(booking => ({
      id: booking.id,
      source: booking.source,
      parentName: booking.parent_name,
      parentPhone: booking.parent_phone,
      parentEmail: booking.parent_email,
      students: (booking.trial_booking_students || []).map((s: any) => ({
        name: s.name,
        schoolName: s.school_name,
        gradeLevel: s.grade_level,
        birthdate: s.birthdate ? new Date(s.birthdate) : undefined,
        subjectInterests: s.subject_interests || []
      })),
      branchId: booking.branch_id,
      status: booking.status,
      assignedTo: booking.assigned_to,
      contactedAt: booking.contacted_at ? new Date(booking.contacted_at) : undefined,
      contactNote: booking.contact_note,
      createdAt: new Date(booking.created_at),
      updatedAt: booking.updated_at ? new Date(booking.updated_at) : undefined,
      isTest: !!booking.is_test,
    }));
  } catch (error) {
    console.error('Error getting trial bookings:', error);
    throw error;
  }
}

// Get new trial booking count (lightweight query for sidebar badge)
export async function getNewTrialCount(branchId?: string | null): Promise<number> {
  try {
    const supabase = getClient();
    let query = supabase
      .from('trial_bookings')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'new')
      .eq('is_test', false);

    if (branchId) {
      query = query.eq('branch_id', branchId);
    }

    const { count, error } = await query;
    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.error('Error getting new trial count:', error);
    return 0;
  }
}

// Get trial bookings by status
export async function getTrialBookingsByStatus(status: TrialBooking['status']): Promise<TrialBooking[]> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from('trial_bookings')
      .select(`
        *,
        trial_booking_students (
          id,
          name,
          school_name,
          grade_level,
          birthdate,
          subject_interests
        )
      `)
      .eq('status', status)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return (data || []).map(booking => ({
      id: booking.id,
      source: booking.source,
      parentName: booking.parent_name,
      parentPhone: booking.parent_phone,
      parentEmail: booking.parent_email,
      students: (booking.trial_booking_students || []).map((s: any) => ({
        name: s.name,
        schoolName: s.school_name,
        gradeLevel: s.grade_level,
        birthdate: s.birthdate ? new Date(s.birthdate) : undefined,
        subjectInterests: s.subject_interests || []
      })),
      branchId: booking.branch_id,
      status: booking.status,
      assignedTo: booking.assigned_to,
      contactedAt: booking.contacted_at ? new Date(booking.contacted_at) : undefined,
      contactNote: booking.contact_note,
      createdAt: new Date(booking.created_at),
      updatedAt: booking.updated_at ? new Date(booking.updated_at) : undefined,
    }));
  } catch (error) {
    console.error('Error getting trial bookings by status:', error);
    throw error;
  }
}

// Get single trial booking
export async function getTrialBooking(id: string): Promise<TrialBooking | null> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from('trial_bookings')
      .select(`
        *,
        trial_booking_students (
          id,
          name,
          school_name,
          grade_level,
          birthdate,
          subject_interests
        )
      `)
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    if (!data) return null;

    return {
      id: data.id,
      source: data.source,
      parentName: data.parent_name,
      parentPhone: data.parent_phone,
      parentEmail: data.parent_email,
      students: (data.trial_booking_students || []).map((s: any) => ({
        name: s.name,
        schoolName: s.school_name,
        gradeLevel: s.grade_level,
        birthdate: s.birthdate ? new Date(s.birthdate) : undefined,
        subjectInterests: s.subject_interests || []
      })),
      branchId: data.branch_id,
      status: data.status,
      assignedTo: data.assigned_to,
      contactedAt: data.contacted_at ? new Date(data.contacted_at) : undefined,
      contactNote: data.contact_note,
      createdAt: new Date(data.created_at),
      updatedAt: data.updated_at ? new Date(data.updated_at) : undefined,
    };
  } catch (error) {
    console.error('Error getting trial booking:', error);
    throw error;
  }
}

// Get trial booking by phone (most recent)
export async function getTrialBookingByPhone(phone: string): Promise<TrialBooking | null> {
  try {
    const supabase = getClient();
    const cleanPhone = phone.replace(/[-\s]/g, '');

    const { data, error } = await supabase
      .from('trial_bookings')
      .select(`
        *,
        trial_booking_students (
          id,
          name,
          school_name,
          grade_level,
          birthdate,
          subject_interests
        )
      `)
      .eq('parent_phone', cleanPhone)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    if (!data) return null;

    return {
      id: data.id,
      source: data.source,
      parentName: data.parent_name,
      parentPhone: data.parent_phone,
      parentEmail: data.parent_email,
      students: (data.trial_booking_students || []).map((s: any) => ({
        name: s.name,
        schoolName: s.school_name,
        gradeLevel: s.grade_level,
        birthdate: s.birthdate ? new Date(s.birthdate) : undefined,
        subjectInterests: s.subject_interests || []
      })),
      branchId: data.branch_id,
      status: data.status,
      assignedTo: data.assigned_to,
      contactedAt: data.contacted_at ? new Date(data.contacted_at) : undefined,
      contactNote: data.contact_note,
      createdAt: new Date(data.created_at),
      updatedAt: data.updated_at ? new Date(data.updated_at) : undefined,
    };
  } catch (error) {
    console.error('Error getting trial booking by phone:', error);
    return null;
  }
}

// Search trial bookings by parent name, phone, or student name
export interface TrialBookingSearchResult {
  booking: TrialBooking;
  matchedVia: 'parent_name' | 'parent_phone' | 'student_name';
}

export async function searchTrialBookings(searchTerm: string): Promise<TrialBookingSearchResult[]> {
  try {
    const supabase = getClient();
    const term = searchTerm.trim();
    if (!term) return [];

    const cleanPhone = term.replace(/[-\s]/g, '');
    const isPhoneSearch = /^[0-9]{3,}$/.test(cleanPhone);

    // Search by parent name or phone
    let query = supabase
      .from('trial_bookings')
      .select(`
        *,
        trial_booking_students (
          id, name, school_name, grade_level, birthdate, subject_interests
        )
      `)
      .order('created_at', { ascending: false });

    if (isPhoneSearch) {
      query = query.ilike('parent_phone', `%${cleanPhone}%`);
    } else {
      query = query.ilike('parent_name', `%${term}%`);
    }

    const { data: bookingMatches, error } = await query.limit(10);
    if (error) throw error;

    const results: TrialBookingSearchResult[] = [];
    const seenBookingIds = new Set<string>();

    for (const booking of (bookingMatches || []) as any[]) {
      seenBookingIds.add(booking.id);
      results.push({
        booking: {
          id: booking.id,
          source: booking.source,
          parentName: booking.parent_name,
          parentPhone: booking.parent_phone,
          parentEmail: booking.parent_email,
          students: (booking.trial_booking_students || []).map((s: any) => ({
            name: s.name,
            schoolName: s.school_name,
            gradeLevel: s.grade_level,
            birthdate: s.birthdate ? new Date(s.birthdate) : undefined,
            subjectInterests: s.subject_interests || [],
          })),
          branchId: booking.branch_id,
          status: booking.status,
          assignedTo: booking.assigned_to,
          contactedAt: booking.contacted_at ? new Date(booking.contacted_at) : undefined,
          contactNote: booking.contact_note,
          createdAt: new Date(booking.created_at),
          updatedAt: booking.updated_at ? new Date(booking.updated_at) : undefined,
        },
        matchedVia: isPhoneSearch ? 'parent_phone' : 'parent_name',
      });
    }

    // Also search by student name if not phone search
    if (!isPhoneSearch) {
      const { data: studentMatches, error: sError } = await supabase
        .from('trial_booking_students')
        .select(`
          *,
          trial_bookings:booking_id (
            *,
            trial_booking_students (
              id, name, school_name, grade_level, birthdate, subject_interests
            )
          )
        `)
        .ilike('name', `%${term}%`)
        .limit(10);

      if (!sError && studentMatches) {
        for (const row of studentMatches as any[]) {
          const b = row.trial_bookings as any;
          if (!b || seenBookingIds.has(b.id)) continue;
          seenBookingIds.add(b.id);

          results.push({
            booking: {
              id: b.id,
              source: b.source,
              parentName: b.parent_name,
              parentPhone: b.parent_phone,
              parentEmail: b.parent_email,
              students: (b.trial_booking_students || []).map((s: any) => ({
                name: s.name,
                schoolName: s.school_name,
                gradeLevel: s.grade_level,
                birthdate: s.birthdate ? new Date(s.birthdate) : undefined,
                subjectInterests: s.subject_interests || [],
              })),
              branchId: b.branch_id,
              status: b.status,
              assignedTo: b.assigned_to,
              contactedAt: b.contacted_at ? new Date(b.contacted_at) : undefined,
              contactNote: b.contact_note,
              createdAt: new Date(b.created_at),
              updatedAt: b.updated_at ? new Date(b.updated_at) : undefined,
            },
            matchedVia: 'student_name',
          });
        }
      }
    }

    return results;
  } catch (error) {
    console.error('Error searching trial bookings:', error);
    return [];
  }
}

// Create trial booking
export async function createTrialBooking(
  data: Omit<TrialBooking, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  try {
    // Create the booking first
    const bookingData: any = {
      source: data.source || 'online',
      parent_name: data.parentName,
      parent_phone: data.parentPhone,
      parent_email: data.parentEmail,
      branch_id: data.branchId,
      status: data.status || 'new',
      assigned_to: data.assignedTo,
      contact_note: data.contactNote,
      contacted_at: data.contactedAt ? data.contactedAt.toISOString() : null,
    };

    const booking = await adminMutation({
      table: 'trial_bookings',
      operation: 'insert',
      data: bookingData,
      options: { select: true, single: true }
    });

    // Create student records
    if (data.students && data.students.length > 0) {
      const studentsData = data.students.map(student => ({
        booking_id: booking.id,
        name: student.name,
        school_name: student.schoolName,
        grade_level: student.gradeLevel,
        birthdate: student.birthdate ? student.birthdate.toISOString().split('T')[0] : null,
        subject_interests: student.subjectInterests || []
      }));

      await adminMutation({
        table: 'trial_booking_students',
        operation: 'insert',
        data: studentsData
      });
    }

    return booking.id;
  } catch (error) {
    console.error('Error creating trial booking:', error);
    throw error;
  }
}

// Update trial booking
export async function updateTrialBooking(
  id: string,
  data: Partial<TrialBooking>
): Promise<void> {
  try {
    // Prepare update data
    const updateData: any = {};

    if (data.source !== undefined) updateData.source = data.source;
    if (data.parentName !== undefined) updateData.parent_name = data.parentName;
    if (data.parentPhone !== undefined) updateData.parent_phone = data.parentPhone;
    if (data.parentEmail !== undefined) updateData.parent_email = data.parentEmail;
    if (data.branchId !== undefined) updateData.branch_id = data.branchId;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.assignedTo !== undefined) updateData.assigned_to = data.assignedTo;
    if (data.contactedAt !== undefined) updateData.contacted_at = data.contactedAt?.toISOString();
    if (data.contactNote !== undefined) updateData.contact_note = data.contactNote;

    // Update booking
    await adminMutation({
      table: 'trial_bookings',
      operation: 'update',
      data: updateData,
      match: { id }
    });

    // Update students if provided
    if (data.students) {
      // Delete existing students
      await adminMutation({
        table: 'trial_booking_students',
        operation: 'delete',
        match: { booking_id: id }
      });

      // Insert new students
      if (data.students.length > 0) {
        const studentsData = data.students.map(student => ({
          booking_id: id,
          name: student.name,
          school_name: student.schoolName,
          grade_level: student.gradeLevel,
          birthdate: student.birthdate
            ? (typeof student.birthdate === 'string'
                ? (student.birthdate as string).slice(0, 10)
                : student.birthdate.toISOString().split('T')[0])
            : null,
          subject_interests: student.subjectInterests || []
        }));

        await adminMutation({
          table: 'trial_booking_students',
          operation: 'insert',
          data: studentsData
        });
      }
    }
  } catch (error) {
    console.error('Error updating trial booking:', error);
    throw error;
  }
}

// Deduplicate students for a booking (fix for earlier bug)
export async function deduplicateBookingStudents(bookingId: string): Promise<number> {
  try {
    const supabase = getClient();

    const { data: students, error } = await supabase
      .from('trial_booking_students')
      .select('*')
      .eq('booking_id', bookingId)
      .order('id', { ascending: true });

    if (error) throw error;
    if (!students || students.length <= 1) return 0;

    // Group by name to find unique students
    const seen = new Map<string, string>(); // name -> first id
    const idsToDelete: string[] = [];

    for (const student of students) {
      const key = student.name;
      if (seen.has(key)) {
        idsToDelete.push(student.id);
      } else {
        seen.set(key, student.id);
      }
    }

    if (idsToDelete.length === 0) return 0;

    await adminMutation({
      table: 'trial_booking_students',
      operation: 'delete',
      filters: [{ column: 'id', op: 'in', value: idsToDelete }]
    });

    return idsToDelete.length;
  } catch (error) {
    console.error('Error deduplicating students:', error);
    throw error;
  }
}

// Delete a student from a booking
// Uses API route to bypass RLS restrictions
export async function deleteBookingStudent(
  bookingId: string,
  studentIndex: number
): Promise<void> {
  try {
    const response = await authFetch(`/api/admin/trial-booking/${bookingId}/student`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentIndex }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to delete student');
    }
  } catch (error) {
    console.error('Error deleting booking student:', error);
    throw error;
  }
}

// Update booking branch (สำหรับแก้ record เก่าที่ไม่มีสาขา)
export async function updateBookingBranch(
  id: string,
  branchId: string
): Promise<void> {
  try {
    await adminMutation({
      table: 'trial_bookings',
      operation: 'update',
      data: { branch_id: branchId },
      match: { id }
    });
  } catch (error) {
    console.error('Error updating booking branch:', error);
    throw error;
  }
}

// Update booking status
export async function updateBookingStatus(
  id: string,
  status: TrialBooking['status'],
  note?: string
): Promise<void> {
  try {
    const updateData: any = { status };

    if (status === 'contacted') {
      updateData.contacted_at = new Date().toISOString();
    }

    if (note) {
      updateData.contact_note = note;
    }

    await adminMutation({
      table: 'trial_bookings',
      operation: 'update',
      data: updateData,
      match: { id }
    });
  } catch (error) {
    console.error('Error updating booking status:', error);
    throw error;
  }
}

// Cancel trial booking
export async function cancelTrialBooking(
  id: string,
  reason?: string
): Promise<void> {
  try {
    // Get booking first to check if it can be cancelled
    const booking = await getTrialBooking(id);
    if (!booking) {
      throw new Error('Booking not found');
    }

    // Check if booking can be cancelled
    if (booking.status === 'cancelled') {
      throw new Error('Booking is already cancelled');
    }

    if (booking.status === 'converted') {
      throw new Error('Cannot cancel converted booking');
    }

    // Update booking status to cancelled
    const updateData: any = { status: 'cancelled' };

    if (reason) {
      updateData.contact_note = reason;
    }

    await adminMutation({
      table: 'trial_bookings',
      operation: 'update',
      data: updateData,
      match: { id }
    });

    // Cancel all associated trial sessions
    const sessions = await getTrialSessionsByBooking(id);

    for (const session of sessions) {
      if (session.status === 'scheduled') {
        await adminMutation({
          table: 'trial_sessions',
          operation: 'update',
          data: {
            status: 'cancelled',
            feedback: reason || 'ยกเลิกการจอง'
          },
          match: { id: session.id }
        });
      }
    }
  } catch (error) {
    console.error('Error cancelling trial booking:', error);
    throw error;
  }
}

// ==================== Trial Sessions ====================

// Get all trial sessions
export async function getTrialSessions(branchId?: string | null): Promise<TrialSession[]> {
  try {
    const supabase = getClient();

    let query = supabase
      .from('trial_sessions')
      .select('*')
      .order('scheduled_date', { ascending: false });

    if (branchId) {
      query = query.eq('branch_id', branchId);
    }

    const { data, error } = await query;

    if (error) throw error;

    // Get reschedule history for all sessions
    const sessionIds = (data || []).map(s => s.id);
    let rescheduleHistories: any = {};

    if (sessionIds.length > 0) {
      const { data: histories, error: historyError } = await supabase
        .from('trial_reschedule_history')
        .select('*')
        .in('session_id', sessionIds)
        .order('rescheduled_at', { ascending: true });

      if (!historyError && histories) {
        // Group by session_id
        histories.forEach((h: any) => {
          if (!rescheduleHistories[h.session_id]) {
            rescheduleHistories[h.session_id] = [];
          }
          rescheduleHistories[h.session_id].push({
            originalDate: new Date(h.original_date),
            originalTime: h.original_time,
            newDate: new Date(h.new_date),
            newTime: h.new_time,
            reason: h.reason,
            rescheduledBy: h.rescheduled_by,
            rescheduledAt: new Date(h.rescheduled_at)
          });
        });
      }
    }

    return (data || []).map(session => ({
      id: session.id,
      bookingId: session.booking_id,
      studentName: session.student_name,
      subjectId: session.subject_id,
      branchId: session.branch_id,
      scheduledDate: new Date(session.scheduled_date),
      startTime: session.start_time,
      endTime: session.end_time,
      teacherId: session.teacher_id,
      roomId: session.room_id,
      roomName: session.room_name,
      status: session.status,
      attended: session.attended,
      feedback: session.feedback,
      interestedLevel: session.interested_level,
      teacherNote: session.teacher_note,
      converted: session.converted,
      convertedToClassId: session.converted_to_class_id,
      conversionNote: session.conversion_note,
      rescheduleHistory: rescheduleHistories[session.id] || [],
      createdAt: new Date(session.created_at),
      completedAt: session.completed_at ? new Date(session.completed_at) : undefined,
    }));
  } catch (error) {
    console.error('Error getting trial sessions:', error);
    throw error;
  }
}

// Get trial sessions by booking
export async function getTrialSessionsByBooking(bookingId: string): Promise<TrialSession[]> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from('trial_sessions')
      .select('*')
      .eq('booking_id', bookingId)
      .order('scheduled_date', { ascending: true });

    if (error) throw error;

    // Get reschedule history for all sessions
    const sessionIds = (data || []).map(s => s.id);
    let rescheduleHistories: any = {};

    if (sessionIds.length > 0) {
      const { data: histories, error: historyError } = await supabase
        .from('trial_reschedule_history')
        .select('*')
        .in('session_id', sessionIds)
        .order('rescheduled_at', { ascending: true });

      if (!historyError && histories) {
        // Group by session_id
        histories.forEach((h: any) => {
          if (!rescheduleHistories[h.session_id]) {
            rescheduleHistories[h.session_id] = [];
          }
          rescheduleHistories[h.session_id].push({
            originalDate: new Date(h.original_date),
            originalTime: h.original_time,
            newDate: new Date(h.new_date),
            newTime: h.new_time,
            reason: h.reason,
            rescheduledBy: h.rescheduled_by,
            rescheduledAt: new Date(h.rescheduled_at)
          });
        });
      }
    }

    return (data || []).map(session => ({
      id: session.id,
      bookingId: session.booking_id,
      studentName: session.student_name,
      subjectId: session.subject_id,
      branchId: session.branch_id,
      scheduledDate: new Date(session.scheduled_date),
      startTime: session.start_time,
      endTime: session.end_time,
      teacherId: session.teacher_id,
      roomId: session.room_id,
      roomName: session.room_name,
      status: session.status,
      attended: session.attended,
      feedback: session.feedback,
      interestedLevel: session.interested_level,
      teacherNote: session.teacher_note,
      converted: session.converted,
      convertedToClassId: session.converted_to_class_id,
      conversionNote: session.conversion_note,
      rescheduleHistory: rescheduleHistories[session.id] || [],
      createdAt: new Date(session.created_at),
      completedAt: session.completed_at ? new Date(session.completed_at) : undefined,
    }));
  } catch (error) {
    console.error('Error getting trial sessions by booking:', error);
    throw error;
  }
}

// Get single trial session
export async function getTrialSession(id: string): Promise<TrialSession | null> {
  try {
    const supabase = getClient();

    const { data, error } = await supabase
      .from('trial_sessions')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    if (!data) return null;

    // Get reschedule history
    const { data: histories } = await supabase
      .from('trial_reschedule_history')
      .select('*')
      .eq('session_id', id)
      .order('rescheduled_at', { ascending: true });

    const rescheduleHistory = (histories || []).map((h: any) => ({
      originalDate: new Date(h.original_date),
      originalTime: h.original_time,
      newDate: new Date(h.new_date),
      newTime: h.new_time,
      reason: h.reason,
      rescheduledBy: h.rescheduled_by,
      rescheduledAt: new Date(h.rescheduled_at)
    }));

    return {
      id: data.id,
      bookingId: data.booking_id,
      studentName: data.student_name,
      subjectId: data.subject_id,
      branchId: data.branch_id,
      scheduledDate: new Date(data.scheduled_date),
      startTime: data.start_time,
      endTime: data.end_time,
      teacherId: data.teacher_id,
      roomId: data.room_id,
      roomName: data.room_name,
      status: data.status,
      attended: data.attended,
      feedback: data.feedback,
      interestedLevel: data.interested_level,
      teacherNote: data.teacher_note,
      converted: data.converted,
      convertedToClassId: data.converted_to_class_id,
      conversionNote: data.conversion_note,
      rescheduleHistory,
      createdAt: new Date(data.created_at),
      completedAt: data.completed_at ? new Date(data.completed_at) : undefined,
    };
  } catch (error) {
    console.error('Error getting trial session:', error);
    throw error;
  }
}

// Create trial session (uses API route to bypass RLS)
export async function createTrialSession(
  data: Omit<TrialSession, 'id' | 'createdAt'>
): Promise<string> {
  try {
    const response = await authFetch('/api/admin/trial-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bookingId: data.bookingId,
        studentName: data.studentName,
        subjectId: data.subjectId,
        scheduledDate: data.scheduledDate.toISOString().split('T')[0],
        startTime: data.startTime,
        endTime: data.endTime,
        teacherId: data.teacherId,
        branchId: data.branchId,
        roomId: data.roomId,
        roomName: data.roomName,
        status: data.status || 'scheduled',
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to create trial session');
    }

    return result.id;
  } catch (error) {
    console.error('Error creating trial session:', error);
    throw error;
  }
}

// Update trial session
export async function updateTrialSession(
  id: string,
  data: Partial<TrialSession>
): Promise<void> {
  try {
    const updateData: any = {};

    if (data.studentName !== undefined) updateData.student_name = data.studentName;
    if (data.subjectId !== undefined) updateData.subject_id = data.subjectId;
    if (data.scheduledDate !== undefined) updateData.scheduled_date = data.scheduledDate.toISOString().split('T')[0];
    if (data.startTime !== undefined) updateData.start_time = data.startTime;
    if (data.endTime !== undefined) updateData.end_time = data.endTime;
    if (data.teacherId !== undefined) updateData.teacher_id = data.teacherId;
    if (data.branchId !== undefined) updateData.branch_id = data.branchId;
    if (data.roomId !== undefined) updateData.room_id = data.roomId;
    if (data.roomName !== undefined) updateData.room_name = data.roomName;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.attended !== undefined) updateData.attended = data.attended;
    if (data.feedback !== undefined) updateData.feedback = data.feedback;
    if (data.teacherNote !== undefined) updateData.teacher_note = data.teacherNote;
    if (data.interestedLevel !== undefined) updateData.interested_level = data.interestedLevel;
    if (data.converted !== undefined) updateData.converted = data.converted;
    if (data.convertedToClassId !== undefined) updateData.converted_to_class_id = data.convertedToClassId;
    if (data.conversionNote !== undefined) updateData.conversion_note = data.conversionNote;
    if (data.completedAt !== undefined) updateData.completed_at = data.completedAt?.toISOString();

    if (data.status === 'attended' || data.status === 'absent') {
      updateData.completed_at = new Date().toISOString();
    }

    await adminMutation({
      table: 'trial_sessions',
      operation: 'update',
      data: updateData,
      match: { id }
    });

    // Auto-update booking status based on all sessions
    if (data.status === 'attended' || data.status === 'absent' || data.status === 'cancelled' || data.converted === true) {
      const session = await getTrialSession(id);
      if (session) {
        await checkAndUpdateBookingStatus(session.bookingId);
      }
    }
  } catch (error) {
    console.error('Error updating trial session:', error);
    throw error;
  }
}

// Helper function to check and update booking status
async function checkAndUpdateBookingStatus(bookingId: string): Promise<void> {
  try {
    const [booking, sessions] = await Promise.all([
      getTrialBooking(bookingId),
      getTrialSessionsByBooking(bookingId)
    ]);

    if (!booking || sessions.length === 0) return;

    // Check if any session has been converted
    const hasConverted = sessions.some(s => s.converted);
    if (hasConverted && booking.status !== 'converted') {
      await updateBookingStatus(bookingId, 'converted');
      return;
    }

    // Check if all sessions are completed (attended, absent, cancelled, or converted)
    const allCompleted = sessions.every(s =>
      s.status === 'attended' ||
      s.status === 'absent' ||
      s.status === 'cancelled' ||
      s.converted
    );

    // Check if at least one session was attended
    const hasAttended = sessions.some(s => s.status === 'attended');

    if (allCompleted && hasAttended && booking.status !== 'completed' && booking.status !== 'converted') {
      await updateBookingStatus(bookingId, 'completed');
    }
  } catch (error) {
    console.error('Error checking and updating booking status:', error);
  }
}

// Cancel trial session
export async function cancelTrialSession(id: string, reason?: string): Promise<void> {
  try {
    await updateTrialSession(id, {
      status: 'cancelled',
      feedback: reason,
    });
  } catch (error) {
    console.error('Error cancelling trial session:', error);
    throw error;
  }
}

// Delete trial session
export async function deleteTrialSession(id: string): Promise<void> {
  try {
    await adminMutation({
      table: 'trial_sessions',
      operation: 'delete',
      match: { id }
    });
  } catch (error) {
    console.error('Error deleting trial session:', error);
    throw error;
  }
}

// Reschedule trial session with history tracking
export async function rescheduleTrialSession(
  sessionId: string,
  newSchedule: {
    scheduledDate: Date;
    startTime: string;
    endTime: string;
    teacherId: string;
    branchId: string;
    roomId: string;
    roomName?: string;
  },
  reason?: string,
  rescheduledBy: string = 'admin'
): Promise<void> {
  try {
    // Get current session data
    const currentSession = await getTrialSession(sessionId);
    if (!currentSession) {
      throw new Error('Trial session not found');
    }

    // Create reschedule history entry
    const historyEntry = {
      session_id: sessionId,
      original_date: currentSession.scheduledDate.toISOString().split('T')[0],
      original_time: currentSession.startTime,
      new_date: newSchedule.scheduledDate.toISOString().split('T')[0],
      new_time: newSchedule.startTime,
      reason: reason || 'ไม่มาเรียนตามนัด',
      rescheduled_by: rescheduledBy,
    };

    await adminMutation({
      table: 'trial_reschedule_history',
      operation: 'insert',
      data: historyEntry
    });

    // Update the session
    const updateData: any = {
      scheduled_date: newSchedule.scheduledDate.toISOString().split('T')[0],
      start_time: newSchedule.startTime,
      end_time: newSchedule.endTime,
      teacher_id: newSchedule.teacherId,
      branch_id: newSchedule.branchId,
      room_id: newSchedule.roomId,
      room_name: newSchedule.roomName,
      status: 'scheduled',
      attended: false,
      feedback: null,
      teacher_note: null,
      interested_level: null,
    };

    await adminMutation({
      table: 'trial_sessions',
      operation: 'update',
      data: updateData,
      match: { id: sessionId }
    });

    // Also update booking status back to scheduled if needed
    const booking = await getTrialBooking(currentSession.bookingId);
    if (booking && booking.status === 'completed') {
      await updateBookingStatus(currentSession.bookingId, 'scheduled');
    }
  } catch (error) {
    console.error('Error rescheduling trial session:', error);
    throw error;
  }
}

// Check room availability for trial with comprehensive checks
export async function checkTrialRoomAvailability(
  branchId: string,
  roomId: string,
  date: Date,
  startTime: string,
  endTime: string,
  teacherId: string,
  excludeSessionId?: string
): Promise<{
  available: boolean;
  conflicts?: Array<{
    type: 'holiday' | 'room_conflict' | 'teacher_conflict';
    message: string;
    details?: any;
  }>;
}> {
  try {
    // Use centralized availability checker
    const { checkAvailability } = await import('../utils/availability');

    const result = await checkAvailability({
      date,
      startTime,
      endTime,
      branchId,
      roomId,
      teacherId,
      excludeId: excludeSessionId,
      excludeType: 'trial'
    });

    return {
      available: result.available,
      conflicts: result.available ? undefined : result.reasons
    };
  } catch (error) {
    console.error('Error checking room availability:', error);
    return {
      available: false,
      conflicts: [{
        type: 'room_conflict',
        message: 'เกิดข้อผิดพลาดในการตรวจสอบ'
      }]
    };
  }
}

// Convert trial to enrollment with enhanced data
export async function convertTrialToEnrollment(
  bookingId: string,
  sessionId: string,
  conversionData: {
    // Parent info
    useExistingParent?: boolean;
    existingParentId?: string;
    parentName: string;
    parentPhone: string;
    parentEmail?: string;
    emergencyPhone?: string;
    address?: {
      houseNumber: string;
      street?: string;
      subDistrict: string;
      district: string;
      province: string;
      postalCode: string;
    };

    // Student info
    useExistingStudent?: boolean;
    existingStudentId?: string;
    studentName?: string;
    studentNickname?: string;
    studentBirthdate?: Date;
    studentGender?: 'M' | 'F';
    studentSchoolName?: string;
    studentGradeLevel?: string;
    studentAllergies?: string;
    studentSpecialNeeds?: string;
    emergencyContact?: string;
    emergencyContactPhone?: string;

    // Class and pricing
    classId: string;
    pricing: {
      originalPrice: number;
      discount: number;
      discountType: 'percentage' | 'fixed';
      finalPrice: number;
      promotionCode?: string;
    };
  }
): Promise<{
  parentId: string;
  studentId: string;
  enrollmentId: string;
}> {
  try {
    // Get booking and session data
    const [booking, session] = await Promise.all([
      getTrialBooking(bookingId),
      getTrialSession(sessionId),
    ]);

    if (!booking || !session) {
      throw new Error('Booking or session not found');
    }

    // Import required services
    const { createParent, createStudent } = await import('./parents');
    const { createEnrollment, checkDuplicateEnrollment, checkAvailableSeats } = await import('./enrollments');
    const { getClass } = await import('./classes');

    let parentId: string;
    let studentId: string;

    // Handle parent
    if (conversionData.useExistingParent && conversionData.existingParentId) {
      parentId = conversionData.existingParentId;
    } else {
      // Create new parent
      const parentData: any = {
        displayName: conversionData.parentName,
        phone: conversionData.parentPhone,
        email: conversionData.parentEmail,
        preferredBranchId: session.branchId,
      };

      if (conversionData.emergencyPhone) {
        parentData.emergencyPhone = conversionData.emergencyPhone;
      }

      if (conversionData.address) {
        parentData.address = conversionData.address;
      }

      parentId = await createParent(parentData);
    }

    // Handle student
    if (conversionData.useExistingStudent && conversionData.existingStudentId) {
      studentId = conversionData.existingStudentId;
    } else {
      // Create new student
      if (!conversionData.studentName || !conversionData.studentNickname || !conversionData.studentBirthdate || !conversionData.studentGender) {
        throw new Error('Missing required student information');
      }

      studentId = await createStudent(parentId, {
        name: conversionData.studentName,
        nickname: conversionData.studentNickname,
        birthdate: conversionData.studentBirthdate,
        gender: conversionData.studentGender,
        schoolName: conversionData.studentSchoolName,
        gradeLevel: conversionData.studentGradeLevel,
        allergies: conversionData.studentAllergies,
        specialNeeds: conversionData.studentSpecialNeeds,
        emergencyContact: conversionData.emergencyContact,
        emergencyPhone: conversionData.emergencyContactPhone,
        isActive: true,
      });
    }

    // Check for duplicate enrollment
    const isDuplicate = await checkDuplicateEnrollment(studentId, conversionData.classId);
    if (isDuplicate) {
      throw new Error('นักเรียนได้ลงทะเบียนในคลาสนี้แล้ว');
    }

    // Check available seats
    const seatsInfo = await checkAvailableSeats(conversionData.classId);
    if (!seatsInfo.available) {
      throw new Error(`คลาสเต็มแล้ว (${seatsInfo.currentEnrolled}/${seatsInfo.maxStudents})`);
    }

    // Get class data for branch ID
    const classData = await getClass(conversionData.classId);
    if (!classData) {
      throw new Error('Class not found');
    }

    // Create enrollment
    const enrollmentId = await createEnrollment({
      studentId,
      classId: conversionData.classId,
      parentId,
      branchId: classData.branchId,
      status: 'active',
      pricing: conversionData.pricing,
      payment: {
        method: 'cash',
        type: 'full',
        status: 'pending',
        paidAmount: 0,
      },
    });

    // Update trial session as converted
    await updateTrialSession(sessionId, {
      converted: true,
      convertedToClassId: conversionData.classId,
      conversionNote: `Converted to ${classData.name}`,
    });

    // Check and update booking status
    await checkAndUpdateBookingStatus(bookingId);

    // Log conversion for tracking
    console.log('Trial conversion successful:', {
      bookingId,
      sessionId,
      parentId,
      studentId,
      enrollmentId,
      classId: conversionData.classId,
      useExistingParent: conversionData.useExistingParent,
      useExistingStudent: conversionData.useExistingStudent,
    });

    return { parentId, studentId, enrollmentId };
  } catch (error) {
    console.error('Error converting trial to enrollment:', error);
    throw error;
  }
}

// Delete trial booking (only for new or cancelled bookings)
// Uses API route to bypass RLS restrictions
export async function deleteTrialBooking(id: string): Promise<void> {
  try {
    const response = await authFetch(`/api/admin/trial-booking/${id}`, {
      method: 'DELETE',
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to delete booking');
    }
  } catch (error) {
    console.error('Error deleting trial booking:', error);
    throw error;
  }
}

// Get trial booking stats
export async function getTrialBookingStats(branchId?: string | null): Promise<{
  total: number;
  byStatus: Record<string, number>;
  conversionRate: number;
  bySource: Record<string, number>;
}> {
  try {
    const bookings = (await getTrialBookings(branchId)).filter(b => !b.isTest);

    const stats = {
      total: bookings.length,
      byStatus: {} as Record<string, number>,
      conversionRate: 0,
      bySource: {} as Record<string, number>,
    };

    // Count by status and source
    bookings.forEach(booking => {
      // By status
      stats.byStatus[booking.status] = (stats.byStatus[booking.status] || 0) + 1;

      // By source
      stats.bySource[booking.source] = (stats.bySource[booking.source] || 0) + 1;
    });

    // Calculate conversion rate
    const converted = stats.byStatus['converted'] || 0;
    const completed = stats.byStatus['completed'] || 0;
    if (completed > 0) {
      stats.conversionRate = (converted / completed) * 100;
    }

    return stats;
  } catch (error) {
    console.error('Error getting trial booking stats:', error);
    return {
      total: 0,
      byStatus: {},
      conversionRate: 0,
      bySource: {},
    };
  }
}
