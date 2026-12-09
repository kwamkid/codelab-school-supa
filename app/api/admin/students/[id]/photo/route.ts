// app/api/admin/students/[id]/photo/route.ts
// POST   { image: 'data:image/jpeg;base64,…' } → upload to private bucket, set
//        students.profile_image = path, delete the previous object → { path, url }
// DELETE → remove the photo (object + column)
// Any active staff (teachers photograph kids in class); branch admins are
// clamped to students of their branches.

import { NextResponse } from 'next/server'
import { requireStaffScope, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import {
  STUDENT_PHOTO_BUCKET, STUDENT_PHOTO_MAX_BYTES, canTouchStudent, isStudentPhotoPath, signStudentPhotos,
} from '@/lib/server/student-photos'

export const dynamic = 'force-dynamic'

async function guard(request: Request, studentId: string) {
  const scope = await requireStaffScope(bearer(request.headers.get('authorization')))
  if (!scope.ok) return { error: NextResponse.json({ error: scope.error }, { status: scope.status }) }
  if (!/^[0-9a-f-]{36}$/i.test(studentId)) return { error: NextResponse.json({ error: 'ไม่พบนักเรียน' }, { status: 404 }) }
  const svc = createServiceClient() as any
  const { data: student } = await svc.from('students').select('id, profile_image').eq('id', studentId).maybeSingle()
  if (!student) return { error: NextResponse.json({ error: 'ไม่พบนักเรียน' }, { status: 404 }) }
  if (!(await canTouchStudent(studentId, scope.branchIds))) {
    return { error: NextResponse.json({ error: 'นักเรียนไม่ได้อยู่ในสาขาของคุณ' }, { status: 403 }) }
  }
  return { svc, student: student as { id: string; profile_image: string | null } }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(request, id)
  if (g.error) return g.error
  try {
    const body = await request.json().catch(() => ({}))
    const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(body?.image || '')
    if (!m) return NextResponse.json({ error: 'กรุณาแนบรูป (jpg/png/webp)' }, { status: 400 })
    const buf = Buffer.from(m[2], 'base64')
    if (buf.length > STUDENT_PHOTO_MAX_BYTES) return NextResponse.json({ error: 'รูปต้องไม่เกิน 2MB' }, { status: 400 })

    const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
    const path = `students/${id}/${Date.now()}.${ext}`
    const up = await g.svc.storage.from(STUDENT_PHOTO_BUCKET).upload(path, buf, { contentType: `image/${m[1]}` })
    if (up.error) return NextResponse.json({ error: 'อัปโหลดรูปไม่สำเร็จ' }, { status: 500 })

    const { error } = await g.svc.from('students').update({ profile_image: path }).eq('id', id)
    if (error) {
      await g.svc.storage.from(STUDENT_PHOTO_BUCKET).remove([path])
      return NextResponse.json({ error: 'บันทึกรูปไม่สำเร็จ' }, { status: 500 })
    }
    const old = g.student.profile_image
    if (isStudentPhotoPath(old) && old !== path) await g.svc.storage.from(STUDENT_PHOTO_BUCKET).remove([old])

    const urls = await signStudentPhotos([path])
    return NextResponse.json({ path, url: urls[path] || null })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(request, id)
  if (g.error) return g.error
  const { error } = await g.svc.from('students').update({ profile_image: null }).eq('id', id)
  if (error) return NextResponse.json({ error: 'ลบรูปไม่สำเร็จ' }, { status: 500 })
  const old = g.student.profile_image
  if (isStudentPhotoPath(old)) await g.svc.storage.from(STUDENT_PHOTO_BUCKET).remove([old])
  return NextResponse.json({ ok: true })
}
