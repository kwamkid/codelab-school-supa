// lib/chat/outbound-parts.ts — what an admin sends in one go, platform-neutral.
//
// The composer / quick replies build a list of parts; the send route turns them
// into platform messages through ONE adapter per platform (CHAT_SEND_ADAPTERS)
// and stores each part as its own chat_messages row. New part kind = add it to
// OutboundPart + every adapter + partPreview. Client-safe (no server imports).

export type OutboundPart =
  | { kind: 'text'; text: string }
  | { kind: 'image'; url: string }
  | { kind: 'video'; url: string }
  | { kind: 'file'; url: string; fileName: string; fileSize?: number };

/** chat_messages.message_type for a part */
export function partMessageType(p: OutboundPart): 'text' | 'image' | 'video' | 'file' {
  return p.kind;
}

/** One-line preview for the conversation list */
export function partPreview(p: OutboundPart): string {
  switch (p.kind) {
    case 'text': return p.text.substring(0, 100);
    case 'image': return '📷 รูปภาพ';
    case 'video': return '🎬 วิดีโอ';
    case 'file': return `📄 ${p.fileName}`;
  }
}

export function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Validate + normalise untrusted JSON from the client */
export function parseParts(raw: unknown): OutboundPart[] {
  if (!Array.isArray(raw)) return [];
  const out: OutboundPart[] = [];
  for (const r of raw as any[]) {
    if (!r || typeof r !== 'object') continue;
    if (r.kind === 'text' && typeof r.text === 'string' && r.text.trim()) {
      out.push({ kind: 'text', text: r.text.trim() });
    } else if ((r.kind === 'image' || r.kind === 'video') && isHttpUrl(r.url)) {
      out.push({ kind: r.kind, url: r.url });
    } else if (r.kind === 'file' && isHttpUrl(r.url)) {
      out.push({
        kind: 'file',
        url: r.url,
        fileName: typeof r.fileName === 'string' && r.fileName.trim() ? r.fileName.trim().slice(0, 200) : 'ไฟล์',
        fileSize: typeof r.fileSize === 'number' ? r.fileSize : undefined,
      });
    }
  }
  return out;
}

function isHttpUrl(v: unknown): v is string {
  return typeof v === 'string' && /^https:\/\//.test(v);
}

// ── Platform adapters ────────────────────────────────────────────────────────

export interface ChatSendAdapter {
  /** platform message objects for the parts, in order */
  toMessages(parts: OutboundPart[]): any[];
}

/** LINE has no "file" message type — a file goes out as a Flex card with an open button */
function lineFileCard(p: Extract<OutboundPart, { kind: 'file' }>) {
  const size = formatFileSize(p.fileSize);
  return {
    type: 'flex',
    altText: `📄 ไฟล์: ${p.fileName}`.slice(0, 400),
    contents: {
      type: 'bubble',
      size: 'kilo',
      body: {
        type: 'box',
        layout: 'horizontal',
        spacing: 'md',
        contents: [
          { type: 'text', text: '📄', size: 'xxl', flex: 0, gravity: 'center' },
          {
            type: 'box',
            layout: 'vertical',
            contents: [
              { type: 'text', text: p.fileName, weight: 'bold', size: 'sm', wrap: true, maxLines: 3 },
              ...(size ? [{ type: 'text', text: size, size: 'xs', color: '#888888' }] : []),
            ],
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#F4511E',
            height: 'sm',
            action: { type: 'uri', label: 'เปิดไฟล์', uri: p.url },
          },
        ],
      },
    },
  };
}

const lineAdapter: ChatSendAdapter = {
  toMessages: (parts) => parts.map((p) => {
    switch (p.kind) {
      case 'text': return { type: 'text', text: p.text };
      case 'image': return { type: 'image', originalContentUrl: p.url, previewImageUrl: p.url };
      case 'video': return { type: 'video', originalContentUrl: p.url, previewImageUrl: p.url };
      case 'file': return lineFileCard(p);
    }
  }),
};

const facebookAdapter: ChatSendAdapter = {
  toMessages: (parts) => parts.map((p) => {
    switch (p.kind) {
      case 'text': return { text: p.text };
      case 'image':
      case 'video':
      case 'file':
        return { attachment: { type: p.kind, payload: { url: p.url, is_reusable: true } } };
    }
  }),
};

/** Instagram DMs cannot carry documents — send the file as a link */
const instagramAdapter: ChatSendAdapter = {
  toMessages: (parts) => parts.map((p) => {
    switch (p.kind) {
      case 'text': return { text: p.text };
      case 'image':
      case 'video':
        return { attachment: { type: p.kind, payload: { url: p.url, is_reusable: true } } };
      case 'file':
        return { text: `📄 ${p.fileName}\n${p.url}` };
    }
  }),
};

export const CHAT_SEND_ADAPTERS: Record<string, ChatSendAdapter> = {
  line: lineAdapter,
  facebook: facebookAdapter,
  instagram: instagramAdapter,
};
