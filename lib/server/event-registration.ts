// Event registration — one writer for the public LIFF route (/api/events/register) and the admin
// test page (/api/admin/events/[id]/test, pattern lib/server/form-test.ts).
// Test registrations (is_test): no seat check, never touch event_schedules.attendees_by_branch,
// no FB conversion, no LINE message; kept out of every count (get_events_with_stats, statistics,
// conversion, reminders) and removed with clearEventTestData.

import { createServiceClient } from '@/lib/supabase/server'
import { sendFBConversionInternal } from '@/lib/fb/handler'
import type { FormTestActor } from '@/lib/server/form-test'

const fail = (message: string, status = 400) => Object.assign(new Error(message), { status })

export async function registerForEvent(data: any, test?: FormTestActor): Promise<{ registrationId: string }> {
  const supabase = createServiceClient() as any
  const isTest = !!test

  if (!data.eventId || !data.scheduleId || !data.branchId) throw fail('Missing required fields')

  const { data: event } = await supabase.from('events').select('name').eq('id', data.eventId).single()
  if (!event) throw fail('Event not found', 404)

  const { data: schedule } = await supabase.from('event_schedules').select('*').eq('id', data.scheduleId).single()
  if (!schedule || schedule.event_id !== data.eventId) throw fail('Schedule not found', 404)

  // Public endpoint: a negative/huge attendeeCount would corrupt the seat counts
  // (e.g. -50 frees seats for everyone else).
  if (!Number.isInteger(data.attendeeCount) || data.attendeeCount < 1 || data.attendeeCount > 100) {
    throw fail('จำนวนผู้เข้าร่วมไม่ถูกต้อง')
  }

  const attendeesByBranch = schedule.attendees_by_branch || {}
  const maxAttendeesByBranch = schedule.max_attendees_by_branch || {}
  const branchId = data.branchId
  const currentBranchAttendees = (attendeesByBranch[branchId] as number) || 0
  const branchMax = (maxAttendeesByBranch[branchId] as number) || 0

  if (!isTest) {
    if (branchMax > 0) {
      if (currentBranchAttendees >= branchMax) throw fail('สาขานี้เต็มแล้ว')
      if (currentBranchAttendees + data.attendeeCount > branchMax) {
        throw fail(`สาขานี้เหลือที่ว่างอีก ${branchMax - currentBranchAttendees} ที่`)
      }
    } else {
      const currentTotal = Object.values(attendeesByBranch).reduce((sum: number, count: any) => sum + count, 0) as number
      if (currentTotal + data.attendeeCount > schedule.max_attendees) {
        throw fail(`เหลือที่ว่างอีก ${schedule.max_attendees - currentTotal} ที่`)
      }
    }
  }

  const registrationData = {
    event_id: data.eventId,
    event_name: event.name,
    schedule_id: data.scheduleId,
    schedule_date: data.scheduleDate,
    schedule_time: `${schedule.start_time || ''} - ${schedule.end_time || ''}`,
    branch_id: data.branchId,
    line_user_id: isTest ? null : data.lineUserId || null,
    parent_name: data.parentName,
    parent_phone: data.parentPhone,
    parent_email: data.parentEmail || null,
    status: 'confirmed',
    attendee_count: data.attendeeCount,
    is_guest: isTest ? true : data.isGuest || false,
    students: (data.students || []).map((s: any) => ({ ...s, birthdate: s.birthdate || null })),
    parents: (data.parents || []).map((p: any) => ({
      name: p.name,
      phone: p.phone,
      email: p.email || null,
      isMainContact: p.isMainContact || false,
    })),
    special_request: data.specialRequest || null,
    referral_source: data.referralSource || null,
    registered_from: 'liff',
    registered_at: new Date().toISOString(),
    is_test: isTest,
  }

  const { data: result, error: insertError } = await supabase.from('event_registrations').insert(registrationData).select('id').single()
  if (insertError) throw insertError
  const registrationId = result.id as string

  if (data.students && data.students.length > 0) {
    const studentRows = data.students.map((s: any) => ({
      registration_id: registrationId,
      student_id: isTest ? null : s.studentId || null,
      name: s.name,
      nickname: s.nickname || '',
      birthdate: s.birthdate || null,
      school_name: s.schoolName || null,
      grade_level: s.gradeLevel || null,
    }))
    const { error } = await supabase.from('event_registration_students').insert(studentRows)
    if (error) console.error('[event-registration] students insert:', error)
  }

  // Main contact is always a parent; additional parents when countingMethod === 'parents'
  const parentRows: any[] = [{
    registration_id: registrationId,
    name: data.parentName,
    phone: data.parentPhone,
    email: data.parentEmail || null,
    is_main_contact: true,
  }]
  for (const p of data.parents || []) {
    if (p.phone === data.parentPhone) continue
    parentRows.push({ registration_id: registrationId, name: p.name, phone: p.phone, email: p.email || null, is_main_contact: p.isMainContact || false })
  }
  const { error: parentError } = await supabase.from('event_registration_parents').insert(parentRows)
  if (parentError) console.error('[event-registration] parents insert:', parentError)

  if (isTest) return { registrationId }

  // Fire FB conversion event (awaited so Vercel doesn't kill the function early)
  try {
    const fbResult = await sendFBConversionInternal({
      event_type: 'event_join',
      phone: data.parentPhone,
      email: data.parentEmail || undefined,
      member_id: data.parentId || undefined,
      entity_id: registrationId,
      branch_id: data.branchId,
    })
    console.log('[FB CAPI] Event registration result:', JSON.stringify(fbResult))
  } catch (fbErr) {
    console.error('[FB CAPI] Event registration error:', fbErr)
  }

  // Take the seats
  const updatedAttendeesByBranch = { ...attendeesByBranch, [branchId]: currentBranchAttendees + data.attendeeCount }
  const allBranchesFull = Object.entries(maxAttendeesByBranch).every(([bid, max]) => ((updatedAttendeesByBranch[bid] as number) || 0) >= (max as number))
  const { error: updateError } = await supabase
    .from('event_schedules')
    .update({
      attendees_by_branch: updatedAttendeesByBranch,
      status: allBranchesFull && Object.keys(maxAttendeesByBranch).length > 0 ? 'full' : 'available',
    })
    .eq('id', data.scheduleId)
  if (updateError) console.error('[event-registration] schedule update:', updateError)

  return { registrationId }
}

/** Delete every test registration of this event (students/parents rows cascade). */
export async function clearEventTestData(eventId: string): Promise<number> {
  const supabase = createServiceClient() as any
  const { data, error } = await supabase.from('event_registrations').delete().eq('event_id', eventId).eq('is_test', true).select('id')
  if (error) throw error
  return (data || []).length
}
