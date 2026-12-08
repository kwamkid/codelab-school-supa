// app/api/admin/chat/send/route.ts — Send message(s) to a customer via the platform API
//
// Body: { conversationId, parts: OutboundPart[], quickReplyItems? }
// Legacy body (content/messageType/mediaUrl/mediaUrls) is still accepted and
// converted to parts. Platform shapes live in CHAT_SEND_ADAPTERS
// (lib/chat/outbound-parts.ts) — this route never switches on part kind.

import { NextRequest, NextResponse } from 'next/server'
import {
  getConversationWithContact,
  insertOutboundMessage,
} from '@/lib/services/chat-webhook'
import { requireStaff, bearer } from '@/lib/server/admin-auth'
import { restSelect } from '@/lib/supabase/rest'
import {
  CHAT_SEND_ADAPTERS,
  parseParts,
  partMessageType,
  type OutboundPart,
} from '@/lib/chat/outbound-parts'

export const dynamic = 'force-dynamic'

/** LINE allows max 5 messages per push request */
const LINE_PUSH_MAX = 5

function legacyToParts(body: any): OutboundPart[] {
  const { content, messageType = 'text', mediaUrl, mediaUrls, fileName, fileSize } = body
  const parts: any[] = []
  if (Array.isArray(mediaUrls) && mediaUrls.length > 0) {
    for (const block of String(content || '').split('\n\n')) parts.push({ kind: 'text', text: block })
    for (const url of mediaUrls) parts.push({ kind: 'image', url })
  } else if (mediaUrl && (messageType === 'image' || messageType === 'video')) {
    parts.push({ kind: messageType, url: mediaUrl })
    if (content) parts.push({ kind: 'text', text: content })
  } else if (mediaUrl && messageType === 'file') {
    parts.push({ kind: 'file', url: mediaUrl, fileName, fileSize })
    if (content) parts.push({ kind: 'text', text: content })
  } else {
    parts.push({ kind: 'text', text: content })
  }
  return parseParts(parts)
}

export async function POST(request: NextRequest) {
  const auth = await requireStaff(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  if (auth.role === 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  try {
    const body = await request.json()
    const { conversationId, quickReplyItems } = body
    const parts = Array.isArray(body.parts) ? parseParts(body.parts) : legacyToParts(body)

    if (!conversationId || parts.length === 0) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const data = await getConversationWithContact(conversationId)
    if (!data) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })

    const { contact, channel } = data
    const platformUserId = contact.platform_user_id
    const adapter = CHAT_SEND_ADAPTERS[channel.type]
    if (!adapter) {
      return NextResponse.json({ error: `Unsupported channel type: ${channel.type}` }, { status: 400 })
    }

    const platformMessages = adapter.toMessages(parts)
    // index of the first part that did not go out (parts.length = all sent)
    let sentUpTo = 0
    const platformIds: (string | undefined)[] = []
    let sendError: string | null = null

    try {
      if (channel.type === 'line') {
        const accessToken = channel.credentials?.accessToken
        if (!accessToken) throw new Error('LINE access token not configured')

        if (quickReplyItems?.length > 0) {
          platformMessages[platformMessages.length - 1].quickReply = {
            items: quickReplyItems.map((item: any) => ({
              type: 'action',
              action: { type: 'message', label: String(item.label).substring(0, 20), text: item.text || item.label },
            })),
          }
        }

        for (let i = 0; i < platformMessages.length; i += LINE_PUSH_MAX) {
          const batch = platformMessages.slice(i, i + LINE_PUSH_MAX)
          const res = await fetch('https://api.line.me/v2/bot/message/push', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
            body: JSON.stringify({ to: platformUserId, messages: batch }),
          })
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            const detail = err.details?.map((d: any) => `${d.property}: ${d.message}`).join(', ')
            throw new Error(`LINE API error: ${err.message || res.statusText}${detail ? ` (${detail})` : ''}`)
          }
          const json = await res.json().catch(() => ({}))
          batch.forEach((_, j) => platformIds.push(json.sentMessages?.[j]?.id))
          sentUpTo = i + batch.length
        }
      } else {
        // facebook / instagram — one Send API call per message, in order
        const pageAccessToken = channel.credentials?.pageAccessToken
        if (!pageAccessToken) throw new Error('Page access token not configured')

        if (quickReplyItems?.length > 0) {
          platformMessages[platformMessages.length - 1].quick_replies = quickReplyItems.map((item: any) => ({
            content_type: 'text',
            title: String(item.label).substring(0, 20),
            payload: item.text || item.label,
          }))
        }

        for (const msg of platformMessages) {
          const res = await fetch(`https://graph.facebook.com/v19.0/me/messages?access_token=${pageAccessToken}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recipient: { id: platformUserId }, message: msg }),
          })
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            throw new Error(`FB/IG API error: ${JSON.stringify(err.error || err)}`)
          }
          const json = await res.json().catch(() => ({}))
          platformIds.push(json.message_id)
          sentUpTo++
        }
      }
    } catch (error: any) {
      console.error('Send message error:', error)
      sendError = error.message || 'send failed'
    }

    // Store every part as its own row — sent ones as sent, the rest as failed
    // Who sent it = the signed-in admin, never a client-supplied id: /reports/chat-admins counts
    // replies by sender_id = admin_users.id (migration 20261208_chat_admin_performance)
    const sid = auth.adminId || 'admin'
    const me = auth.adminId
      ? (await restSelect<{ display_name: string; nickname: string | null }>('admin_users', {
          id: `eq.${auth.adminId}`, select: 'display_name,nickname', limit: '1',
        }).catch(() => null))?.[0]
      : null
    const sname = me?.nickname || me?.display_name || 'Admin'
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]
      await insertOutboundMessage({
        conversationId,
        senderId: sid,
        senderName: sname,
        messageType: partMessageType(p),
        content: p.kind === 'text' ? p.text : undefined,
        mediaUrl: p.kind === 'text' ? undefined : p.url,
        metadata: p.kind === 'file' ? { fileName: p.fileName, fileSize: p.fileSize } : undefined,
        platformMessageId: platformIds[i],
        status: i < sentUpTo ? 'sent' : 'failed',
        errorMessage: i < sentUpTo ? undefined : sendError || undefined,
      })
    }

    if (sendError) {
      return NextResponse.json({ error: sendError, sent: sentUpTo }, { status: 500 })
    }
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Chat send error:', error)
    return NextResponse.json({ error: error.message || 'Internal error' }, { status: 500 })
  }
}
