// lib/server/student-photos.ts — server side of student photos (owner 9 Dec 2026).
// Children's photos are PRIVATE: bucket `student-photos` (public=false),
// students.profile_image holds the storage PATH (students/<id>/<ts>.jpg),
// browsers only ever get short-lived signed URLs.

import { createServiceClient } from '@/lib/supabase/server'

export const STUDENT_PHOTO_BUCKET = 'student-photos'
export const STUDENT_PHOTO_MAX_BYTES = 2 * 1024 * 1024
export const SIGNED_URL_TTL_S = 3600

/** A profile_image value that lives in our private bucket (not an old http/data URL). */
export function isStudentPhotoPath(v: string | null | undefined): v is string {
  return !!v && /^students\/[0-9a-f-]{36}\/[\w.-]+$/i.test(v)
}

/**
 * Branch admins may only touch students of their branches. A student with no
 * enrollment yet (brand-new) is allowed — nothing to clamp on.
 */
export async function canTouchStudent(studentId: string, branchIds: string[] | null | undefined): Promise<boolean> {
  if (!branchIds) return true
  const svc = createServiceClient() as any
  const { data } = await svc.from('enrollments').select('branch_id').eq('student_id', studentId).limit(200)
  const rows: { branch_id: string | null }[] = data || []
  if (rows.length === 0) return true
  return rows.some((r) => r.branch_id && branchIds.includes(r.branch_id))
}

/** path → signed URL in ONE storage call. Unknown/invalid paths are skipped. */
export async function signStudentPhotos(paths: string[]): Promise<Record<string, string>> {
  const valid = Array.from(new Set(paths.filter(isStudentPhotoPath))).slice(0, 500)
  if (valid.length === 0) return {}
  const svc = createServiceClient() as any
  const { data, error } = await svc.storage.from(STUDENT_PHOTO_BUCKET).createSignedUrls(valid, SIGNED_URL_TTL_S)
  if (error) throw new Error(error.message)
  const out: Record<string, string> = {}
  for (const row of data || []) if (row.path && row.signedUrl) out[row.path] = row.signedUrl
  return out
}
