// lib/marketing/content.ts — one source for the marketing pages' labels and colours
// (/marketing/insights, /marketing/calendar). Parent concerns K1–K8 come from the chat analysis
// of 27 Dec 2026 (codelab-content/pain-points.md); DB rows store the codes only.

import {
  Backpack, BookOpen, CalendarClock, CircleHelp, Clapperboard, Compass, GalleryHorizontalEnd, GraduationCap, Image as ImageIcon,
  Images, Languages, LineChart, MapPin, MessageCircleWarning, Repeat, School, Sprout, Tag, TentTree, Trophy, Users,
  UserRoundCheck, Baby, Lightbulb, type LucideIcon,
} from 'lucide-react'
import type { PillTone } from '@/components/ui/pill'

/** data-tone values — colours live in globals.css "Colour tones" */
export type Tone = 'blue' | 'orange' | 'aqua' | 'yellow' | 'magenta' | 'green' | 'violet' | 'red' | 'slate'
export interface Look { tone: Tone; icon: LucideIcon }

/** Donut topics (chat_insights.topics.items[].key). The 8 biggest get a hue in the checked order, the rest slate. */
const TOPIC_LOOK: Record<string, Look> = {
  time: { tone: 'blue', icon: CalendarClock },
  age: { tone: 'orange', icon: Baby },
  branch: { tone: 'aqua', icon: MapPin },
  price: { tone: 'yellow', icon: Tag },
  trial: { tone: 'magenta', icon: UserRoundCheck },
  compete: { tone: 'green', icon: Trophy },
  course: { tone: 'violet', icon: Compass },
  leave: { tone: 'red', icon: Repeat },
  camp: { tone: 'slate', icon: TentTree },
  siblings: { tone: 'slate', icon: Users },
  basics: { tone: 'slate', icon: Sprout },
  teacher: { tone: 'slate', icon: Languages },
  progress: { tone: 'slate', icon: LineChart },
  prepare: { tone: 'slate', icon: Backpack },
}
export const topicLook = (key: string): Look => TOPIC_LOOK[key] ?? { tone: 'slate', icon: CircleHelp }

/** One colour + icon per finding (chat_insights.slug); findings that are also a donut topic keep its hue. */
const INSIGHT_LOOK: Record<string, Look> = {
  overview: { tone: 'yellow', icon: Lightbulb },
  'help-choose': { tone: 'violet', icon: Compass },
  'ad-unanswered': { tone: 'red', icon: MessageCircleWarning },
  timing: { tone: 'blue', icon: CalendarClock },
  'prior-experience': { tone: 'aqua', icon: School },
  'future-goals': { tone: 'orange', icon: GraduationCap },
  competition: { tone: 'green', icon: Trophy },
  'siblings-friends': { tone: 'magenta', icon: Users },
  'class-size-teacher': { tone: 'orange', icon: BookOpen },
  english: { tone: 'aqua', icon: Languages },
  camp: { tone: 'yellow', icon: TentTree },
}
export const insightLook = (slug: string): Look => INSIGHT_LOOK[slug] ?? { tone: 'slate', icon: Lightbulb }

export const CONCERNS: Record<string, { label: string; tone: PillTone }> = {
  K1: { label: 'ลูกเรียนได้ไหม', tone: 'blue' },
  K2: { label: 'เรียนแล้วได้อะไร / คุ้มไหม', tone: 'emerald' },
  K3: { label: 'อยากให้ลูกไปแข่ง', tone: 'amber' },
  K4: { label: 'ครูและขนาดห้อง', tone: 'violet' },
  K5: { label: 'เริ่มคอร์สไหน / ต่อยังไง', tone: 'indigo' },
  K6: { label: 'รอบเวลา / สาขา / ชดเชย', tone: 'teal' },
  K7: { label: 'ลูกเรียนเป็นยังไงบ้าง', tone: 'pink' },
  K8: { label: 'เรียนกับพี่น้อง / เพื่อน', tone: 'orange' },
}

export type Funnel = 'awareness' | 'interest' | 'decision' | 'action'
export const FUNNEL: Record<Funnel, { label: string; hint: string; pill: PillTone; tone: Tone }> = {
  awareness: { label: 'รู้จัก', hint: 'ให้คนเห็น CodeLab', pill: 'blue', tone: 'blue' },
  interest: { label: 'สนใจ', hint: 'ให้อยากรู้ต่อ', pill: 'amber', tone: 'yellow' },
  decision: { label: 'ตัดสินใจ', hint: 'ตอบข้อกังวล', pill: 'pink', tone: 'magenta' },
  action: { label: 'ลงมือ', hint: 'ชวนทัก / จอง', pill: 'green', tone: 'green' },
}

export type PlanStatus = 'idea' | 'writing' | 'waiting_photos' | 'draft' | 'scheduled' | 'published'
export const PLAN_STATUS: Record<PlanStatus, { label: string; tone: PillTone }> = {
  idea: { label: 'ไอเดีย', tone: 'gray' },
  writing: { label: 'กำลังเขียน', tone: 'blue' },
  waiting_photos: { label: 'รอรูป', tone: 'amber' },
  draft: { label: 'Draft ใน aoosocial', tone: 'violet' },
  scheduled: { label: 'ตั้งเวลาแล้ว', tone: 'indigo' },
  published: { label: 'โพสต์แล้ว', tone: 'emerald' },
}

export const FORMAT_LABEL: Record<string, string> = {
  single: 'รูปเดียว',
  multi: 'หลายรูป (Multi-photo)',
  carousel: 'Carousel',
  video: 'คลิป',
}

export const FORMAT_ICON: Record<string, LucideIcon> = {
  single: ImageIcon,
  multi: Images,
  carousel: GalleryHorizontalEnd,
  video: Clapperboard,
}

export const CHANNEL_LABEL: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram' }

export interface InsightMessage {
  id: string
  at: string
  direction: 'inbound' | 'outbound'
  type: string
  anchor: boolean
  text: string
}
export interface InsightProof {
  id: string
  conversationId: string
  platform: string
  note: string
  messages: InsightMessage[]
}
/** n/of draws a meter ("54 of 115"); kind 'button' = presses of an FB ad button (bar list) */
export interface InsightNumber { label: string; value: string; n?: number; of?: number; kind?: 'button' }
export interface InsightTopic {
  key: string
  label: string
  /** chat rooms that asked about it — one room can ask about several topics */
  rooms: number
  examples: string[]
  /** slug of the finding that covers it */
  insight?: string
}
export interface Insight {
  id: string
  slug: string
  title: string
  concern: string | null
  headline: string
  finding: string
  numbers: InsightNumber[]
  /** overview row only; base = rooms counted */
  topics: { base: number; items: InsightTopic[] } | null
  contentUse: string | null
  ownerNote: string | null
  asOf: string
  proofs: InsightProof[]
}

export interface PlanPost {
  id: string
  post_date: string
  post_time: string
  title: string
  angle: string | null
  funnel: Funnel
  concerns: string[]
  format: string
  channels: string[]
  cta: string | null
  caption: string | null
  photo_folder: string | null
  status: PlanStatus
  aoosocial_post_id: string | null
  aoosocial_review_url: string | null
  notes: string | null
}
