// lib/server/staff-notify.ts — ONE place that tells the office team something happened.
//  • who: active super_admin + branch_admin; a branch event goes only to admins of that branch
//    (empty branch_ids = all branches) + every super_admin
//  • bell = row in `notifications` (user_id = auth user id, user_type 'admin') — only when `bell`
//  • phone/desktop = Web Push to every device the person turned notifications on (lib/server/push.ts)
// Never throws — callers are webhooks / public forms.
import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToAdmins, type PushPayload } from '@/lib/server/push'

interface StaffRow { id: string; auth_user_id: string | null; role: string; branch_ids: string[] | null }

let cache: { at: number; rows: StaffRow[] } | null = null
async function officeStaff(): Promise<StaffRow[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.rows
  const { data } = await (createServiceClient() as any)
    .from('admin_users')
    .select('id, auth_user_id, role, branch_ids')
    .eq('is_active', true)
    .in('role', ['super_admin', 'branch_admin'])
  cache = { at: Date.now(), rows: data || [] }
  return cache.rows
}

export async function notifyStaff(opts: {
  /** event of one branch (or several, e.g. a chat contact tagged with 2 branches); empty = everyone */
  branchIds?: (string | null | undefined)[]
  push: PushPayload
  /** also list it under the bell */
  bell?: { type: 'trial_booking'; data?: Record<string, unknown> }
}): Promise<void> {
  try {
    const branches = (opts.branchIds || []).filter(Boolean) as string[]
    const staff = (await officeStaff()).filter((s) =>
      s.role === 'super_admin' || !branches.length || !s.branch_ids?.length || branches.some((b) => s.branch_ids!.includes(b)))
    if (!staff.length) return

    if (opts.bell) {
      const rows = staff.filter((s) => s.auth_user_id).map((s) => ({
        user_id: s.auth_user_id,
        user_type: 'admin',
        type: opts.bell!.type,
        title: opts.push.title,
        body: opts.push.body,
        action_url: opts.push.url || null,
        data: opts.bell!.data || {},
        is_read: false,
      }))
      if (rows.length) {
        const { error } = await (createServiceClient() as any).from('notifications').insert(rows)
        if (error) console.error('[notifyStaff] bell insert failed', error)
      }
    }
    await sendPushToAdmins(staff.map((s) => s.id), opts.push)
  } catch (e) {
    console.error('[notifyStaff] error', e)
  }
}
