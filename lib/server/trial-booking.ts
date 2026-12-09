// Online trial booking — one writer for the public LIFF route (/api/liff/trial-booking) and the admin
// test page (/api/admin/trial/test, pattern lib/server/form-test.ts).
// Test bookings (is_test): no FB conversion, no notifyStaff push/bell; hidden from /trial lists, the sidebar
// badge, reports and followups (RPCs skip is_test) except the "ข้อมูลทดสอบ" filter; removed with clearTrialTestData.
/* eslint-disable @typescript-eslint/no-explicit-any */

import { createServiceClient } from '@/lib/supabase/server'
import { notifyStaff } from '@/lib/server/staff-notify'
import { sendFBConversionInternal } from '@/lib/fb/handler'
import type { FormTestActor } from '@/lib/server/form-test'

export interface TrialBookingRequest {
  source: 'online' | 'walkin' | 'phone'
  fbc?: string
  fbp?: string
  clientUserAgent?: string
  parentName: string
  parentPhone: string
  parentEmail?: string
  branchId: string
  students: Array<{
    name: string
    schoolName?: string
    gradeLevel?: string
    birthdate?: string
    subjectInterests: string[]
  }>
  contactNote?: string
  status: string
}

const fail = (message: string, status = 400) => Object.assign(new Error(message), { status })

export async function createOnlineTrialBooking(body: TrialBookingRequest, test?: FormTestActor): Promise<{ bookingId: string }> {
  const supabase = createServiceClient()
  const isTest = !!test

  // Validate required fields
  if (!body.parentName || !body.parentPhone || !body.branchId) {
    throw fail('กรุณากรอกข้อมูลให้ครบถ้วน')
  }

  // Validate phone format
  const phoneRegex = /^0[0-9]{8,9}$/
  const cleanPhone = body.parentPhone.replace(/[-\s]/g, '')
  if (!phoneRegex.test(cleanPhone)) {
    throw fail('เบอร์โทรศัพท์ไม่ถูกต้อง')
  }

  // Validate email if provided
  if (body.parentEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.parentEmail)) {
    throw fail('รูปแบบอีเมลไม่ถูกต้อง')
  }

  // Validate students
  if (!body.students || body.students.length === 0) {
    throw fail('กรุณาเพิ่มข้อมูลนักเรียนอย่างน้อย 1 คน')
  }

  for (let i = 0; i < body.students.length; i++) {
    const student = body.students[i]
    if (!student.name || !student.name.trim()) {
      throw fail(`กรุณากรอกชื่อนักเรียนคนที่ ${i + 1}`)
    }
    if (!student.subjectInterests || student.subjectInterests.length === 0) {
      throw fail(`กรุณาเลือกวิชาที่สนใจสำหรับนักเรียนคนที่ ${i + 1}`)
    }
  }

  // Verify branch exists
  const { data: branch, error: branchError } = await supabase
    .from('branches')
    .select('id, is_active')
    .eq('id', body.branchId)
    .single()

  if (branchError || !branch) {
    throw fail('ไม่พบข้อมูลสาขาที่เลือก')
  }

  const branchData = branch as { id: string; is_active: boolean }
  if (!branchData.is_active) {
    throw fail('สาขาที่เลือกไม่เปิดให้บริการ')
  }

  // Create booking data (without students - they go in a separate table)
  const bookingData = {
    source: body.source || 'online',
    parent_name: body.parentName.trim(),
    parent_phone: cleanPhone,
    parent_email: body.parentEmail?.trim() || null,
    branch_id: body.branchId,
    status: 'new',
    contact_note: body.contactNote?.trim() || null,
    // Meta click ids from the browser (Conversions API match keys)
    fbc: typeof body.fbc === 'string' ? body.fbc.slice(0, 500) : null,
    fbp: typeof body.fbp === 'string' ? body.fbp.slice(0, 200) : null,
    client_user_agent: typeof body.clientUserAgent === 'string' ? body.clientUserAgent.slice(0, 500) : null,
    is_test: isTest,
  }

  console.log('Creating booking with data:', bookingData)

  // Create booking
  const { data: booking, error: insertError } = await supabase
    .from('trial_bookings')
    .insert(bookingData as any)
    .select('id')
    .single()

  if (insertError || !booking) {
    console.error('Error creating booking:', insertError)
    throw insertError || new Error('Failed to create booking')
  }

  const bookingId = (booking as any).id
  console.log('Booking created successfully:', bookingId)

  // Create student records in separate table
  if (body.students && body.students.length > 0) {
    const studentsData = body.students.map(s => ({
      booking_id: bookingId,
      name: s.name.trim(),
      school_name: s.schoolName?.trim() || null,
      grade_level: s.gradeLevel || null,
      // date column; an ISO timestamp string's date part is what we want
      birthdate: s.birthdate ? s.birthdate.split('T')[0] : null,
      subject_interests: s.subjectInterests || []
    }))

    console.log('Creating students with data:', studentsData)

    const { error: studentsError } = await supabase
      .from('trial_booking_students')
      .insert(studentsData as any)

    if (studentsError) {
      console.error('Error creating students:', studentsError)
      // Rollback: delete the booking if students failed
      await supabase.from('trial_bookings').delete().eq('id', bookingId)
      throw studentsError
    }

    console.log('Students created successfully')
  }

  // Test rows ("ทดลองกรอกฟอร์ม"): no FB conversion, no staff push/bell
  if (isTest) return { bookingId }

  // Fire FB conversion event (await so Vercel doesn't kill the function early)
  try {
    const fbResult = await sendFBConversionInternal({
      event_type: 'trial',
      phone: cleanPhone,
      email: body.parentEmail || undefined,
      entity_id: bookingId,
      branch_id: body.branchId,
      fbc: bookingData.fbc || undefined,
      fbp: bookingData.fbp || undefined,
      client_user_agent: bookingData.client_user_agent || undefined,
    })
    console.log('[FB CAPI] Trial booking result:', JSON.stringify(fbResult))
  } catch (fbErr) {
    console.error('[FB CAPI] Trial booking event error:', fbErr)
  }

  // Tell the office team: bell + phone push (admins of this branch + super_admin)
  const kids = (body.students || []).map((k) => k.name?.trim()).filter(Boolean)
  await notifyStaff({
    branchIds: [body.branchId],
    push: {
      title: '🎓 มีคนจองทดลองเรียน',
      body: `${body.parentName.trim()}${kids.length ? ` · ${kids.join(', ')}` : ''}`,
      url: `/trial/${bookingId}`,
      tag: `trial-${bookingId}`,
    },
    bell: { type: 'trial_booking', data: { bookingId, branchId: body.branchId } },
  })


  return { bookingId }
}

/** Delete every test booking (students/contact logs cascade; sessions an admin added are removed first). */
export async function clearTrialTestData(): Promise<number> {
  const supabase = createServiceClient() as any
  const { data: rows, error } = await supabase.from('trial_bookings').select('id').eq('is_test', true)
  if (error) throw error
  const ids = ((rows || []) as { id: string }[]).map((r) => r.id)
  if (!ids.length) return 0
  const { data: sessions } = await supabase.from('trial_sessions').select('id').in('booking_id', ids)
  const sessionIds = ((sessions || []) as { id: string }[]).map((s) => s.id)
  if (sessionIds.length) {
    await supabase.from('customer_followups').delete().eq('kind', 'trial').in('ref_id', sessionIds)
    const { error: se } = await supabase.from('trial_sessions').delete().in('id', sessionIds)
    if (se) throw se
  }
  const { error: de } = await supabase.from('trial_bookings').delete().in('id', ids)
  if (de) throw de
  return ids.length
}
