// lib/server/teacher-self.ts
// Signed-in staff → their linked teachers.id (admin_users.teacher_id).
// Used by every /api/teacher/* route; never trust a teacherId from the client.

import { requireStaff, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export async function resolveSelfTeacherId(
  request: Request
): Promise<{ teacherId?: string; error?: string; status?: number }> {
  const staff = await requireStaff(bearer(request.headers.get('authorization')))
  if (!staff.ok) return { error: staff.error, status: staff.status ?? 401 }

  const svc = createServiceClient()
  const { data: adminUser } = await svc
    .from('admin_users')
    .select('teacher_id')
    .eq('id', staff.adminId!)
    .maybeSingle()
  if (!adminUser?.teacher_id) return { error: 'no_teacher_profile', status: 404 }
  return { teacherId: adminUser.teacher_id }
}

/**
 * Which teacher a /teacher-page API should show: super_admin may pass any
 * `requested` teacher id (executive view); everyone else gets their own.
 */
export async function resolveViewTeacherId(
  request: Request,
  requested: string | null
): Promise<{ teacherId?: string; error?: string; status?: number }> {
  if (!requested) return resolveSelfTeacherId(request)
  const staff = await requireStaff(bearer(request.headers.get('authorization')))
  if (!staff.ok) return { error: staff.error, status: staff.status ?? 401 }
  if (staff.role !== 'super_admin') return resolveSelfTeacherId(request)
  return { teacherId: requested }
}
