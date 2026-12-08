// app/api/admin/reports/chat-export/route.ts
// GET ?from&to[&channel][&admin=<admin id>][&groups=1][&names=1][&format=md|jsonl][&count=1]
// Chat transcripts for an AI to read (who answered well / on point). super_admin only.
//  • customers are "ลูกค้า" unless names=1 (privacy by default) · admins keep their names (that is the point)
//  • phone numbers / emails in the text are masked
//  • count=1 → { rooms, messages, truncated } for the page preview
// Data: get_chat_export (migration 20261208_chat_admin_performance), capped at MAX messages.

import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { formatDuration } from '@/lib/format'

export const dynamic = 'force-dynamic'

const YMD = /^\d{4}-\d{2}-\d{2}$/
const CHANNELS = new Set(['line', 'facebook'])
const UUID = /^[0-9a-f-]{36}$/i
const MAX = 20000

interface Row {
  conversation_id: string
  channel: string
  contact_name: string | null
  at: string
  direction: 'inbound' | 'outbound'
  sender: string | null
  message_type: string
  content: string | null
}

const CHANNEL_LABEL: Record<string, string> = { line: 'LINE', facebook: 'Facebook' }

function mask(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<อีเมล>')
    .replace(/(\+?66|0)[\s-]?\d{1,2}[\s-]?\d{3}[\s-]?\d{3,4}/g, '<เบอร์โทร>')
}

function bodyOf(r: Row): string {
  const text = (r.content || '').trim()
  if (r.message_type === 'text') return mask(text)
  const kind: Record<string, string> = {
    image: '[รูปภาพ]', sticker: '[สติกเกอร์]', video: '[วิดีโอ]', file: '[ไฟล์]', audio: '[เสียง]', location: '[ตำแหน่ง]', template: '[การ์ด]',
  }
  const tag = kind[r.message_type] || `[${r.message_type}]`
  if (r.message_type === 'sticker' || !text || text === tag) return tag
  return `${tag} ${mask(text)}`
}

const hhmm = (iso: string) =>
  new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' }).slice(0, 16) // YYYY-MM-DD HH:MM

function groupRooms(rows: Row[]) {
  const rooms = new Map<string, Row[]>()
  for (const r of rows) {
    const list = rooms.get(r.conversation_id)
    if (list) list.push(r)
    else rooms.set(r.conversation_id, [r])
  }
  return rooms
}

function toMarkdown(rows: Row[], opts: { from: string; to: string; names: boolean; truncated: boolean }): string {
  const rooms = groupRooms(rows)
  const out: string[] = []
  out.push(`# บทสนทนาแชท CodeLab ${opts.from} ถึง ${opts.to}`)
  out.push('')
  out.push('ไฟล์นี้สำหรับให้ AI อ่านเพื่อประเมินการตอบแชทของแอดมิน (โรงเรียนสอนเขียนโค้ด/หุ่นยนต์สำหรับเด็ก ลูกค้าคือผู้ปกครอง)')
  out.push('รูปแบบ: แต่ละห้อง = หนึ่งบทสนทนา · แต่ละบรรทัด = [วันเวลา] ผู้ส่ง: ข้อความ · "(ตอบหลัง X)" = เวลาที่ลูกค้ารอนับจากข้อความแรกที่ยังไม่มีคนตอบ')
  out.push('"ตอบนอกแอป" = ตอบจากแอป LINE OA / Facebook โดยตรง ระบบไม่รู้ว่าแอดมินคนไหน · เบอร์โทรและอีเมลถูกซ่อนแล้ว')
  out.push('')
  out.push('คำถามที่ให้ AI วิเคราะห์ (ปรับได้):')
  out.push('ข้อ 1) แอดมินแต่ละคนตอบตรงคำถามไหม ตอบครบไหม มีคำถามไหนถูกข้าม')
  out.push('ข้อ 2) น้ำเสียงสุภาพ เป็นมิตร เหมาะกับผู้ปกครองไหม')
  out.push('ข้อ 3) ชวนนัดทดลองเรียน/ลงทะเบียนได้ดีไหม ปิดการขายได้ไหม')
  out.push('ข้อ 4) ห้องไหนลูกค้าหายไปเพราะตอบช้าหรือตอบไม่ตรง')
  out.push('ข้อ 5) สรุปจุดแข็ง จุดที่ควรปรับ ของแอดมินแต่ละคน พร้อมตัวอย่างข้อความ')
  if (opts.truncated) out.push(`\n⚠️ ข้อมูลถูกตัดที่ ${MAX.toLocaleString()} ข้อความ (ห้องล่าสุดก่อน) — เลือกช่วงวันที่สั้นลงเพื่อให้ครบ`)
  out.push('')

  let n = 0
  for (const list of rooms.values()) {
    n += 1
    const first = list[0]
    const who = opts.names && first.contact_name ? first.contact_name : `ลูกค้า #${n}`
    out.push(`---`)
    out.push(`## ห้อง ${n} · ${CHANNEL_LABEL[first.channel] || first.channel} · ${who}`)
    let waitingSince: number | null = null
    for (const r of list) {
      const t = new Date(r.at).getTime()
      let who2: string
      let note = ''
      if (r.direction === 'inbound') {
        who2 = opts.names && r.sender ? `ลูกค้า (${r.sender})` : 'ลูกค้า'
        if (waitingSince === null) waitingSince = t
      } else {
        who2 = `แอดมิน ${r.sender || ''}`.trim()
        if (waitingSince !== null) note = ` (ตอบหลัง ${formatDuration((t - waitingSince) / 1000)})`
        waitingSince = null
      }
      out.push(`[${hhmm(r.at)}] ${who2}${note}: ${bodyOf(r).replace(/\n+/g, ' / ')}`)
    }
    out.push('')
  }
  return out.join('\n')
}

function toJsonl(rows: Row[], names: boolean): string {
  const rooms = groupRooms(rows)
  const lines: string[] = []
  let n = 0
  for (const [id, list] of rooms) {
    n += 1
    lines.push(JSON.stringify({
      room: n,
      conversationId: id,
      channel: list[0].channel,
      customer: names ? list[0].contact_name : null,
      messages: list.map(r => ({
        at: hhmm(r.at),
        role: r.direction === 'inbound' ? 'customer' : 'admin',
        admin: r.direction === 'outbound' ? r.sender : undefined,
        type: r.message_type,
        text: bodyOf(r),
      })),
    }))
  }
  return lines.join('\n') + '\n'
}

export async function GET(request: NextRequest) {
  const auth = await requireSuperAdmin(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const q = request.nextUrl.searchParams
  const from = q.get('from') || ''
  const to = q.get('to') || ''
  if (!YMD.test(from) || !YMD.test(to) || from > to) {
    return NextResponse.json({ error: 'ช่วงวันที่ไม่ถูกต้อง' }, { status: 400 })
  }
  const channel = q.get('channel')
  const admin = q.get('admin')
  const names = q.get('names') === '1'
  const format = q.get('format') === 'jsonl' ? 'jsonl' : 'md'

  try {
    const supabase = createServiceClient() as any
    const { data, error } = await supabase.rpc('get_chat_export', {
      p_from: from, p_to: to,
      p_channels: channel && CHANNELS.has(channel) ? [channel] : null,
      p_admin: admin && UUID.test(admin) ? admin : null,
      p_include_groups: q.get('groups') === '1',
      p_limit: MAX,
    })
    if (error) throw error
    const rows = (data || []) as Row[]
    const truncated = rows.length >= MAX

    if (q.get('count') === '1') {
      const roomCount = new Set(rows.map(r => r.conversation_id)).size
      const answered = rows.filter(r => r.direction === 'outbound').length
      return NextResponse.json({ rooms: roomCount, messages: rows.length, adminMessages: answered, truncated })
    }

    const body = format === 'jsonl' ? toJsonl(rows, names) : toMarkdown(rows, { from, to, names, truncated })
    const file = `codelab-chat-${from}_${to}.${format === 'jsonl' ? 'jsonl' : 'md'}`
    return new NextResponse(body, {
      headers: {
        'Content-Type': format === 'jsonl' ? 'application/x-ndjson; charset=utf-8' : 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="${file}"`,
      },
    })
  } catch (e) {
    console.error('[reports/chat-export] error:', e)
    return NextResponse.json({ error: 'export ไม่สำเร็จ' }, { status: 500 })
  }
}
