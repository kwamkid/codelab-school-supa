'use client';

// Chat composer — text + attachments (images / videos / PDF & documents).
// • attach: button · drag & drop anywhere in the room (MessageArea calls addFiles) · Ctrl/⌘+V
// • "/" at the start = pick a quick reply inline (↑ ↓ Enter/Tab, Esc closes)
// • quick-reply variables ({{ชื่อผู้ปกครอง}} …) resolve on insert — lib/chat/quick-reply-vars.ts
// Files are uploaded on send (not on pick), then everything goes out in ONE request.

import { authFetch } from '@/lib/auth-fetch';
import {
  useState, useRef, useCallback, KeyboardEvent, useEffect, useMemo,
  forwardRef, useImperativeHandle, ClipboardEvent,
} from 'react';
import { Send, Paperclip, X, Loader2, Film, Zap, FileText, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { QuickReplyDialog } from './quick-reply-dialog';
import { Tooltip } from '@/components/ui/tooltip';
import { Textarea } from '@/components/ui/textarea';
import { ChatQuickReply } from '@/types/models';
import { getQuickReplies } from '@/lib/services/chat';
import { formatFileSize, type OutboundPart } from '@/lib/chat/outbound-parts';
import { resolveQuickReplyVars, unresolvedVars, type QuickReplyVarContext } from '@/lib/chat/quick-reply-vars';

/** What the file picker accepts — keep in step with BUCKET_CONFIG['chat-media'] in app/api/upload/route.ts */
export const CHAT_ATTACH_ACCEPT = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/quicktime', 'video/webm',
  'application/pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv', '.zip',
].join(',');

const MAX_ATTACHMENTS = 10;
const LIMITS = { image: 10 * 1024 * 1024, video: 25 * 1024 * 1024, file: 25 * 1024 * 1024 };

interface Attachment {
  id: string;
  kind: 'image' | 'video' | 'file';
  name: string;
  size?: number;
  /** local File still to upload — absent for quick-reply attachments (already hosted) */
  file?: File;
  /** object URL (local) or hosted URL */
  url: string;
}

export interface MessageInputHandle {
  addFiles: (files: FileList | File[]) => void;
}

interface MessageInputProps {
  /** Send parts in one request (page adds optimistic bubbles) */
  onSendParts: (parts: OutboundPart[]) => void;
  /** values for quick-reply variables in this room */
  varContext?: QuickReplyVarContext;
  disabled?: boolean;
  autoFocus?: boolean;
}

// Quick replies are shared by every room — load once per page session
let quickReplyCache: ChatQuickReply[] | null = null;

let attachSeq = 0;
function kindOf(file: File): Attachment['kind'] {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  return 'file';
}

/** All hosted attachments of a quick reply */
export function quickReplyAttachments(reply: ChatQuickReply): Attachment[] {
  const imgs = reply.images?.length ? reply.images : reply.imageUrl ? [reply.imageUrl] : [];
  return [
    ...imgs.map((url): Attachment => ({ id: `qa-${++attachSeq}`, kind: 'image', name: 'รูปภาพ', url })),
    ...(reply.files || []).map((f): Attachment => ({ id: `qa-${++attachSeq}`, kind: 'file', name: f.name, size: f.size, url: f.url })),
  ];
}

export const MessageInput = forwardRef<MessageInputHandle, MessageInputProps>(function MessageInput(
  { onSendParts, varContext = {}, disabled = false, autoFocus = true },
  ref,
) {
  const [value, setValue] = useState('');
  const [uploading, setUploading] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [quickReplyOpen, setQuickReplyOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false); // phone: ⚡📎 folded behind ›
  const [replies, setReplies] = useState<ChatQuickReply[]>(quickReplyCache || []);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sendingRef = useRef(false);

  useEffect(() => {
    if (autoFocus && textareaRef.current) textareaRef.current.focus();
  }, [autoFocus]);

  // Free object URLs when the room closes
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  useEffect(() => () => {
    attachmentsRef.current.forEach(a => { if (a.file) URL.revokeObjectURL(a.url); });
  }, []);

  const resizeTextarea = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  }, []);
  useEffect(resizeTextarea, [value, resizeTextarea]);

  // ── Attachments ──
  const addFiles = useCallback((files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setAttachments(prev => {
      const next = [...prev];
      for (const file of list) {
        if (next.length >= MAX_ATTACHMENTS) { toast.error(`แนบได้สูงสุด ${MAX_ATTACHMENTS} ไฟล์ต่อครั้ง`); break; }
        const kind = kindOf(file);
        if (file.size > LIMITS[kind]) {
          toast.error(`${file.name} ใหญ่เกิน ${Math.round(LIMITS[kind] / 1024 / 1024)}MB`);
          continue;
        }
        next.push({ id: `att-${++attachSeq}`, kind, name: file.name || 'ไฟล์', size: file.size, file, url: URL.createObjectURL(file) });
      }
      return next;
    });
    textareaRef.current?.focus();
  }, []);

  useImperativeHandle(ref, () => ({ addFiles }), [addFiles]);

  const removeAttachment = (id: string) => {
    setAttachments(prev => {
      const a = prev.find(x => x.id === id);
      if (a?.file) URL.revokeObjectURL(a.url);
      return prev.filter(x => x.id !== id);
    });
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.files || []);
    if (files.length > 0) {
      e.preventDefault();
      addFiles(files);
    }
  };

  // ── Quick replies (dialog + "/" inline) ──
  const loadReplies = useCallback(async () => {
    try {
      const data = await getQuickReplies();
      quickReplyCache = data;
      setReplies(data);
    } catch { /* keep what we have */ }
  }, []);

  const slashMatch = /^\/(\S*)$/.exec(value);
  const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : null;
  const slashOpen = slashQuery !== null && !slashDismissed;

  useEffect(() => {
    if (slashOpen && !quickReplyCache) loadReplies();
  }, [slashOpen, loadReplies]);
  useEffect(() => { setSlashIndex(0); }, [slashQuery]);
  useEffect(() => { if (slashQuery === null) setSlashDismissed(false); }, [slashQuery]);

  const slashResults = useMemo(() => {
    if (slashQuery === null) return [];
    const q = slashQuery;
    return replies
      .filter(r => !q || r.title.toLowerCase().includes(q) || r.content.toLowerCase().includes(q))
      .slice(0, 8);
  }, [replies, slashQuery]);

  /** Put a quick reply into the composer (variables resolved) so it can be edited */
  const insertQuickReply = useCallback((reply: ChatQuickReply) => {
    const text = resolveQuickReplyVars(reply.content, varContext);
    setValue(text);
    const extra = quickReplyAttachments(reply);
    if (extra.length) setAttachments(prev => [...prev, ...extra].slice(0, MAX_ATTACHMENTS));
    const missing = unresolvedVars(text);
    if (missing.length) toast.warning(`ยังไม่มีข้อมูล: ${missing.join(', ')} — แก้ในช่องพิมพ์ก่อนส่ง`);
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    });
  }, [varContext]);

  /** "ส่งเลย" from the dialog: text blocks, then images, then files — in one request */
  const sendQuickReplyNow = useCallback((reply: ChatQuickReply) => {
    const text = resolveQuickReplyVars(reply.content, varContext);
    const missing = unresolvedVars(text);
    if (missing.length) {
      // never send a raw {{token}} to a parent — let the admin fill it in
      insertQuickReply(reply);
      return;
    }
    const parts: OutboundPart[] = [
      ...text.split('\n\n').map(b => b.trim()).filter(Boolean).map((t): OutboundPart => ({ kind: 'text', text: t })),
      ...quickReplyAttachments(reply).map((a): OutboundPart =>
        a.kind === 'file' ? { kind: 'file', url: a.url, fileName: a.name, fileSize: a.size } : { kind: a.kind, url: a.url }),
    ];
    if (parts.length) onSendParts(parts);
  }, [varContext, insertQuickReply, onSendParts]);

  // ── Send ──
  const handleSend = useCallback(async () => {
    if (disabled || sendingRef.current) return;
    const text = value.trim();
    if (!text && attachments.length === 0) return;
    const missing = unresolvedVars(text);
    if (missing.length) {
      toast.error(`ยังมีตัวแปรที่ไม่ได้แทนค่า: ${missing.join(', ')}`);
      return;
    }

    sendingRef.current = true;
    setUploading(true);
    try {
      // Upload local files in parallel; hosted ones pass through
      const hosted = await Promise.all(attachments.map(async (a) => {
        if (!a.file) return a;
        const form = new FormData();
        form.append('file', a.file);
        form.append('bucket', 'chat-media');
        const res = await authFetch('/api/upload', { method: 'POST', body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`${a.name}: ${data.error || 'อัปโหลดไม่สำเร็จ'}`);
        return { ...a, url: data.url as string };
      }));

      const parts: OutboundPart[] = [];
      if (text) parts.push({ kind: 'text', text });
      for (const a of hosted) {
        parts.push(a.kind === 'file'
          ? { kind: 'file', url: a.url, fileName: a.name, fileSize: a.size }
          : { kind: a.kind, url: a.url });
      }
      onSendParts(parts);

      attachments.forEach(a => { if (a.file) URL.revokeObjectURL(a.url); });
      setAttachments([]);
      setValue('');
      textareaRef.current?.focus();
    } catch (error: any) {
      toast.error(error.message || 'อัปโหลดไม่สำเร็จ');
    } finally {
      setUploading(false);
      sendingRef.current = false;
    }
  }, [value, attachments, disabled, onSendParts]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashOpen && slashResults.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSlashIndex(i => (i + 1) % slashResults.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSlashIndex(i => (i - 1 + slashResults.length) % slashResults.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insertQuickReply(slashResults[slashIndex]); return; }
    }
    if (slashOpen && e.key === 'Escape') { e.preventDefault(); setSlashDismissed(true); return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const canSend = !!value.trim() || attachments.length > 0;

  return (
    <>
      <QuickReplyDialog
        open={quickReplyOpen}
        onClose={() => { setQuickReplyOpen(false); loadReplies(); }}
        resolveText={(t) => resolveQuickReplyVars(t, varContext)}
        onSendNow={sendQuickReplyNow}
        onInsert={insertQuickReply}
      />

      <div className="relative border-t dark:border-slate-700 bg-white dark:bg-slate-800 px-2 pt-2 pb-safe md:px-4 md:pt-3 md:pb-3">
        {/* "/" quick-reply picker */}
        {slashOpen && (
          <div className="absolute left-2 right-2 md:left-4 md:right-4 bottom-full mb-1 z-20 rounded-xl bg-white dark:bg-slate-800 shadow-lg max-h-72 overflow-y-auto">
            <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400 border-b dark:border-slate-700 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-500" />
              ข้อความสำเร็จรูป · ↑↓ เลือก · Enter ใส่ · Esc ปิด
            </div>
            {slashResults.length === 0 ? (
              <p className="px-3 py-3 text-base text-gray-400">
                {replies.length === 0 ? 'กำลังโหลด...' : 'ไม่พบข้อความที่ตรงกัน'}
              </p>
            ) : slashResults.map((r, i) => (
              <button
                key={r.id}
                type="button"
                onMouseDown={(e) => { e.preventDefault(); insertQuickReply(r); }}
                onMouseEnter={() => setSlashIndex(i)}
                className={cn(
                  'w-full text-left px-3 py-2 flex items-start gap-2',
                  i === slashIndex ? 'bg-amber-50 dark:bg-amber-900/20' : 'hover:bg-gray-50 dark:hover:bg-slate-700',
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-base font-medium text-gray-900 dark:text-white truncate">/{r.title}</p>
                  <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{r.content}</p>
                </div>
                {(r.images?.length > 0 || r.files?.length > 0) && (
                  <span className="shrink-0 text-sm text-gray-400 mt-1">
                    {r.images?.length ? `🖼 ${r.images.length}` : ''} {r.files?.length ? `📄 ${r.files.length}` : ''}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Attachment strip */}
        {attachments.length > 0 && (
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
            {attachments.map(a => (
              <div key={a.id} className="relative shrink-0 pt-2 pr-2">
                {a.kind === 'image' ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={a.url} alt="" className="h-20 w-20 object-cover rounded-lg border dark:border-slate-600" />
                ) : (
                  <div className="h-20 w-44 flex items-center gap-2 bg-gray-100 dark:bg-slate-700 rounded-lg px-3 border dark:border-slate-600">
                    {a.kind === 'video'
                      ? <Film className="h-6 w-6 text-gray-500 shrink-0" />
                      : <FileText className="h-6 w-6 text-red-500 shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-sm text-gray-800 dark:text-gray-100 line-clamp-2 break-all">{a.name}</p>
                      {a.size ? <p className="text-sm text-gray-500">{formatFileSize(a.size)}</p> : null}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeAttachment(a.id)}
                  disabled={uploading}
                  aria-label="เอาออก"
                  className="absolute top-0 right-0 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center shadow-sm hover:bg-red-600 disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={CHAT_ATTACH_ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="flex items-end gap-1">
          {/* phone: tools fold behind › so the text box gets the width (aoocommerce ChatComposer) */}
          <Button
            type="button"
            size="icon"
            variant="bare"
            onClick={() => setToolsOpen((o) => !o)}
            aria-expanded={toolsOpen}
            aria-label="เครื่องมือ"
            className="md:hidden shrink-0 w-8 h-10"
          >
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ChevronRight className={cn('w-5 h-5 transition-transform', toolsOpen && 'rotate-180')} />}
          </Button>
          <div className={cn(toolsOpen ? 'flex' : 'hidden', 'md:flex items-end gap-1 shrink-0')}>
          <Tooltip label="ข้อความสำเร็จรูป (หรือพิมพ์ / )"><Button
            type="button"
            size="icon"
            variant="bare"
            onClick={() => setQuickReplyOpen(true)}
            disabled={disabled || uploading}
            className="shrink-0 w-8 h-10 hover:text-amber-600"
          >
            <Zap className="w-5 h-5" />
          </Button></Tooltip>

          <Tooltip label="แนบรูป วิดีโอ หรือไฟล์ PDF (ลากมาวาง / Ctrl+V ได้)"><Button
            type="button"
            size="icon"
            variant="bare"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || uploading}
            className="shrink-0 w-8 h-10 hover:text-blue-600"
          >
            <Paperclip className="w-5 h-5" />
          </Button></Tooltip>
          </div>

          <Textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onFocus={() => setToolsOpen(false)}
            placeholder="พิมพ์ข้อความ หรือ /"
            disabled={disabled || uploading}
            rows={1}
            className={cn(
              'flex-1 min-w-0 min-h-10 shadow-none resize-none rounded-[15px] border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 md:px-4 py-2 leading-6 text-base font-[family-name:var(--font-chat)]',
              'text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 outline-none',
              'focus:border-blue-300 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30',
              'disabled:opacity-50 disabled:cursor-not-allowed transition-colors',
            )}
          />

          <Button
            size="icon"
            onClick={handleSend}
            disabled={disabled || uploading || !canSend}
            aria-label="ส่ง"
            className={cn(
              'shrink-0 size-10 rounded-full',
              canSend
                ? 'bg-blue-500 hover:bg-blue-600 text-white'
                : 'bg-gray-100 dark:bg-slate-700 text-gray-400 dark:text-gray-500',
            )}
          >
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </Button>
        </div>
      </div>
    </>
  );
});
