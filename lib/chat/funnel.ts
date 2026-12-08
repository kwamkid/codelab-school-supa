// lib/chat/funnel.ts — course sales funnel: ONE registry for stage names, order,
// colours and who sets them. Read by the chat list pill, the room panel stepper,
// the list filter and /reports/chat-funnel. Stages are computed in SQL
// (chat_funnel_rows, migration 20261207_chat_funnel) — keep keys in step.

import type { PillTone } from '@/components/ui/pill';

export type FunnelStage =
  | 'new' | 'interested' | 'trial_booked' | 'trial_attended'
  | 'enrolled' | 'paid' | 'ending' | 'renewed'
  | 'not_interested' | 'unreachable' | 'no_show';

export type FunnelManual = 'interested' | 'not_interested' | 'unreachable';

export interface FunnelStageDef {
  key: FunnelStage;
  label: string;
  tone: PillTone;
  /** what moves a chat into this stage — shown as a hint */
  how: string;
  /** set by an admin (others come from real data) */
  manual?: boolean;
  /** exit stages sit outside the main line */
  exit?: boolean;
}

/** Main line, in order */
export const FUNNEL_STAGES: FunnelStageDef[] = [
  { key: 'new', label: 'ทักเข้ามา', tone: 'gray', how: 'ทุกแชทเริ่มที่ขั้นนี้' },
  { key: 'interested', label: 'สนใจคอร์ส', tone: 'blue', how: 'แอดมินกด "สนใจคอร์ส" และเลือกวิชา', manual: true },
  { key: 'trial_booked', label: 'นัดทดลองเรียน', tone: 'indigo', how: 'มีการจองทดลองเรียน (จองจากแชท หรือเบอร์ตรงกับครอบครัว)' },
  { key: 'trial_attended', label: 'มาทดลองแล้ว', tone: 'violet', how: 'เช็คชื่อทดลองเรียนว่า "มา"' },
  { key: 'enrolled', label: 'ลงทะเบียน (รอชำระ)', tone: 'amber', how: 'มีการลงทะเบียนคอร์ส ยังจ่ายไม่ครบ' },
  { key: 'paid', label: 'ชำระแล้ว', tone: 'green', how: 'จ่ายค่าคอร์สครบ' },
  { key: 'ending', label: 'ใกล้จบคอร์ส', tone: 'orange', how: 'คอร์สที่เรียนอยู่จะจบใน 30 วัน และยังไม่ได้ลงคอร์สต่อ' },
  { key: 'renewed', label: 'เรียนต่อ', tone: 'emerald', how: 'ลงคอร์สถัดไปต่อจากคอร์สเดิม' },
];

export const FUNNEL_EXITS: FunnelStageDef[] = [
  { key: 'not_interested', label: 'ไม่สนใจ', tone: 'gray', how: 'แอดมินกด "ไม่สนใจ"', manual: true, exit: true },
  { key: 'unreachable', label: 'ติดต่อไม่ได้', tone: 'gray', how: 'แอดมินกด "ติดต่อไม่ได้"', manual: true, exit: true },
  { key: 'no_show', label: 'ไม่มาทดลอง', tone: 'red', how: 'ขาดทดลองเรียน และไม่มีนัดใหม่', exit: true },
];

const ALL = [...FUNNEL_STAGES, ...FUNNEL_EXITS];
const BY_KEY = Object.fromEntries(ALL.map(s => [s.key, s])) as Record<FunnelStage, FunnelStageDef>;

export function funnelStage(key: string | null | undefined): FunnelStageDef {
  return BY_KEY[(key || 'new') as FunnelStage] || BY_KEY.new;
}

/** index on the main line (exits map to where they dropped off) */
export function funnelRank(key: FunnelStage): number {
  if (key === 'no_show') return 2;
  if (key === 'not_interested' || key === 'unreachable') return 0;
  return FUNNEL_STAGES.findIndex(s => s.key === key);
}

/** Filter dropdown options */
export const FUNNEL_FILTER_OPTIONS = ALL.map(s => ({ value: s.key, label: s.label }));

/** What get_chat_funnel returns per conversation */
export interface ChatFunnelInfo {
  conversationId: string;
  stage: FunnelStage;
  stageAt?: string;
  manual?: FunnelManual | null;
  manualByName?: string | null;
  interestSubjectIds: string[];
  adCampaign?: string | null;
  adName?: string | null;
  adTitle?: string | null;
  adPhoto?: string | null;
  adFirstAt?: string | null;
  adCount: number;
}
