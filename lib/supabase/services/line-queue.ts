// lib/supabase/services/line-queue.ts
// Processes the LINE notification outbox queue: resolves each pending row,
// pushes the LINE message(s), and marks the row sent/failed (with retry).
// Shared by the immediate-process route and the hourly cron safety-net.

import { createServiceClient } from '../server';
import { getLineSettings } from './line-settings';
import { sendMakeupNotification, getParentLineIds } from './line-notifications';
import { logNotification, type NotificationLog } from '@/lib/services/notification-logger';

const LINE_PUSH_URL = 'https://api.line.me/v2/bot/message/push';
const MAX_RETRY = 5;
// A row being sent carries sent_at while still 'pending'; after this long the sender is taken for dead
const CLAIM_MS = 10 * 60_000;

interface ProcessResult {
  processed: number;
  sent: number;
  failed: number;
  skipped?: string;
}

export async function processLineQueue(limit = 100): Promise<ProcessResult> {
  const settings = await getLineSettings();
  const token = settings?.messagingChannelAccessToken;
  if (!settings?.enableNotifications || !token) {
    return { processed: 0, sent: 0, failed: 0, skipped: 'notifications disabled' };
  }

  const supabase = createServiceClient() as any;

  // Pending rows that still have retries left and nobody is sending, oldest first
  const free = `sent_at.is.null,sent_at.lt.${new Date(Date.now() - CLAIM_MS).toISOString()}`;
  const { data: rows } = await supabase
    .from('line_notification_queue')
    .select('*')
    .eq('status', 'pending')
    .lt('retry_count', MAX_RETRY)
    .or(free)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (!rows || rows.length === 0) return { processed: 0, sent: 0, failed: 0 };

  // Small caches across rows
  const classCache = new Map<string, any>();
  const subjectCache = new Map<string, any>();
  const teacherCache = new Map<string, any>();

  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      // Claim first: the hourly cron and a staff save can run at the same moment
      const { data: claimed } = await supabase
        .from('line_notification_queue')
        .update({ sent_at: new Date().toISOString() })
        .eq('id', row.id)
        .eq('status', 'pending')
        .or(free)
        .select('id');
      if (!claimed?.length) continue;

      // Too late to be useful ("tomorrow's schedule" after that day began): never send it
      if (row.payload?.expiresAt && Date.parse(row.payload.expiresAt) <= Date.now()) {
        await supabase
          .from('line_notification_queue')
          .update({ status: 'failed', sent_at: null, last_error: 'expired before it could be sent' })
          .eq('id', row.id);
        failed++;
        continue;
      }

      // Dispatch by type → 'sent' (delivered), 'noop' (nothing to send), or { error }
      let outcome: 'sent' | 'noop' | { error: string };

      if (row.type === 'feedback') {
        if (settings.enableFeedbackNotifications === false) {
          outcome = 'noop'; // feedback notifications turned off in settings
        } else {
          const built = await buildFeedbackMessages(supabase, row, { classCache, subjectCache, teacherCache });
          if (!built) {
            outcome = 'noop';
          } else {
            // fan-out: ผู้รับหลัก + ผู้รับเพิ่มเติมของครอบครัว (log แยกรายคน)
            const lineIds = await getParentLineIds(undefined, built.to);
            let anySent = false;
            let lastError = 'no recipients';
            for (const to of lineIds) {
              const result = await pushLine(token, to, built.messages);
              if (result === 'sent') anySent = true;
              else lastError = result.error;
              await logNotification({
                type: 'feedback',
                recipientType: 'parent',
                lineUserId: to,
                studentId: built.meta.studentId,
                studentName: built.meta.studentName,
                classId: built.meta.classId,
                className: built.meta.className,
                scheduleId: built.meta.scheduleId,
                messagePreview: built.meta.messagePreview,
                status: result === 'sent' ? 'success' : 'failed',
                errorMessage: result === 'sent' ? undefined : result.error,
              });
            }
            outcome = anySent ? 'sent' : { error: lastError };
          }
        }
      } else if (row.type === 'makeup') {
        const ok = await sendMakeupNotification(row.ref_id, (row.payload?.kind as any) || 'scheduled');
        outcome = ok ? 'sent' : { error: 'sendMakeupNotification returned false' };
      } else if (row.type === 'custom') {
        const to = row.payload?.to;
        const messages = row.payload?.messages;
        outcome = to && Array.isArray(messages) && messages.length ? await pushLine(token, to, messages) : 'noop';
        if (row.payload?.log && outcome !== 'noop') {
          await logNotification({
            ...(row.payload.log as NotificationLog),
            lineUserId: to,
            status: outcome === 'sent' ? 'success' : 'failed',
            errorMessage: outcome === 'sent' ? undefined : outcome.error,
          });
        }
      } else {
        outcome = { error: `unknown type: ${row.type}` };
      }

      if (outcome === 'sent' || outcome === 'noop') {
        await supabase
          .from('line_notification_queue')
          .update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null })
          .eq('id', row.id);
        if (outcome === 'sent') sent++;
      } else {
        await markFailed(supabase, row, outcome.error);
        failed++;
      }
    } catch (e: any) {
      await markFailed(supabase, row, e?.message || 'error');
      failed++;
    }
  }

  return { processed: rows.length, sent, failed };
}

/**
 * ใส่ LINE message objects ลงคิว — แถวละผู้รับ — แล้วพยายามส่งทันที (cron รายชั่วโมง
 * เป็นตาข่ายรอง ไม่มีทางหาย). `messages` ส่งตรงเข้า LINE push API จึงใส่ได้ทั้ง
 * text / image / flex. ใช้โดยทุก sender ที่ประกอบข้อความเอง.
 */
export async function enqueueLineMessages(
  lineUserIds: string[],
  messages: any[],
  opts: { expiresAt?: string } = {}
): Promise<void> {
  const targets = Array.from(new Set(lineUserIds.filter(Boolean)))
  await enqueueLineBatch(targets.map((to) => ({ to, messages, ...opts })))
}

export interface LineQueueItem {
  to: string
  messages: any[]
  /** ISO time after which the message is pointless and must not be sent */
  expiresAt?: string
  /** also write a notification_logs row (shows in Reports → Notification Logs) */
  log?: Omit<NotificationLog, 'status' | 'lineUserId' | 'errorMessage'>
}

/** A different message per recipient: one insert, one send run. Returns how many were queued. */
export async function enqueueLineBatch(items: LineQueueItem[]): Promise<number> {
  const rows = items.filter((i) => i.to && i.messages.length)
  if (rows.length === 0) return 0

  const supabase = createServiceClient() as any
  const { error } = await supabase
    .from('line_notification_queue')
    .insert(rows.map((payload) => ({ type: 'custom', status: 'pending', payload })))
  if (error) {
    console.error('[enqueueLineBatch] enqueue failed:', error.message)
    return 0
  }
  try {
    await processLineQueue()
  } catch (e) {
    console.error('[enqueueLineBatch] immediate process failed (cron will retry):', e)
  }
  return rows.length
}

/** ข้อความ text ล้วน (shortcut ของ enqueueLineMessages) */
export async function enqueueLineText(lineUserIds: string[], text: string): Promise<void> {
  await enqueueLineMessages(lineUserIds, [{ type: 'text', text }])
}

// Push a LINE message payload; returns 'sent' or { error }
async function pushLine(token: string, to: string, messages: any[]): Promise<'sent' | { error: string }> {
  const res = await fetch(LINE_PUSH_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, messages }),
  });
  if (res.ok) return 'sent';
  const errText = await res.text();
  return { error: `LINE ${res.status}: ${errText.slice(0, 300)}` };
}

// retry_count++ ; flip to 'failed' once it reaches MAX_RETRY
async function markFailed(supabase: any, row: any, error: string) {
  const nextRetry = (row.retry_count || 0) + 1;
  await supabase
    .from('line_notification_queue')
    .update({
      status: nextRetry >= MAX_RETRY ? 'failed' : 'pending',
      retry_count: nextRetry,
      sent_at: null,
      last_error: error,
    })
    .eq('id', row.id);
}

// Resolve a feedback row into a LINE push payload. Returns null when there's
// nothing to send (no feedback/photos, or parent has no LINE id).
async function buildFeedbackMessages(
  supabase: any,
  row: any,
  caches: { classCache: Map<string, any>; subjectCache: Map<string, any>; teacherCache: Map<string, any> }
): Promise<{
  to: string;
  messages: any[];
  meta: { studentId: string; studentName: string; classId: string; className: string; scheduleId: string; messagePreview: string };
} | null> {
  // Current feedback + photos for this attendance record
  const { data: att } = await supabase
    .from('attendance')
    .select('feedback, photos')
    .eq('schedule_id', row.schedule_id)
    .eq('student_id', row.student_id)
    .single();

  const feedback: string = (att?.feedback || '').trim();
  const photos: string[] = Array.isArray(att?.photos) ? att.photos : [];
  if (!feedback && photos.length === 0) return null;

  // Schedule → class
  const { data: sched } = await supabase
    .from('class_schedules')
    .select('class_id, session_number, actual_teacher_id')
    .eq('id', row.schedule_id)
    .single();
  if (!sched) return null;

  let cls = caches.classCache.get(sched.class_id);
  if (!cls) {
    const { data } = await supabase
      .from('classes')
      .select('name, subject_id, teacher_id')
      .eq('id', sched.class_id)
      .single();
    cls = data;
    caches.classCache.set(sched.class_id, cls);
  }
  if (!cls) return null;

  let subject = caches.subjectCache.get(cls.subject_id);
  if (subject === undefined) {
    const { data } = await supabase.from('subjects').select('name').eq('id', cls.subject_id).single();
    subject = data;
    caches.subjectCache.set(cls.subject_id, subject);
  }

  const teacherId = sched.actual_teacher_id || cls.teacher_id;
  let teacher = caches.teacherCache.get(teacherId);
  if (teacher === undefined) {
    const { data } = await supabase.from('teachers').select('name, nickname').eq('id', teacherId).single();
    teacher = data;
    caches.teacherCache.set(teacherId, teacher);
  }
  const teacherName = teacher?.nickname || teacher?.name || '';

  // Student → parent LINE id
  const { data: student } = await supabase
    .from('students')
    .select('name, nickname, parent_id')
    .eq('id', row.student_id)
    .single();
  if (!student?.parent_id) return null;

  const { data: parent } = await supabase
    .from('parents')
    .select('line_user_id')
    .eq('id', student.parent_id)
    .single();
  const lineUserId = parent?.line_user_id;
  if (!lineUserId) return null;

  const studentName = student.nickname || student.name || '';
  const sessionLabel = sched.session_number ? ` (ครั้งที่ ${sched.session_number})` : '';
  const subjectName = subject?.name || cls.name;

  const header =
    `📝 Feedback จากครู\n\n` +
    `นักเรียน: ${studentName}\n` +
    `วิชา: ${subjectName}${sessionLabel}\n` +
    `จากครู: ครู${teacherName}` +
    (feedback ? `\n\n"${feedback}"` : '') +
    `\n\nดูทั้งหมดได้ที่เมนู Teacher Feedback`;

  const messages: any[] = [{ type: 'text', text: header }];
  for (const url of photos.slice(0, 4)) {
    messages.push({ type: 'image', originalContentUrl: url, previewImageUrl: url });
  }

  const messagePreview = feedback
    ? feedback.slice(0, 100)
    : `แนบรูป ${photos.length} รูป`;

  return {
    to: lineUserId,
    messages,
    meta: {
      studentId: row.student_id,
      studentName,
      classId: sched.class_id,
      className: cls.name,
      scheduleId: row.schedule_id,
      messagePreview,
    },
  };
}
