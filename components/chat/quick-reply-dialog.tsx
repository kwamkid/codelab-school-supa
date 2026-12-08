'use client';

// Quick replies — list / create-edit / preview. A reply = text blocks (split on
// a blank line → separate bubbles) + images + files (PDF …). Variables from
// lib/chat/quick-reply-vars.ts are inserted as tokens and resolved per room.

import { authFetch } from '@/lib/auth-fetch';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Zap, Plus, X, Trash2, Search, Loader2, ImagePlus, Pencil, FileText, Paperclip, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ChatQuickReply, QuickReplyFile } from '@/types/models';
import { getQuickReplies, createQuickReply, updateQuickReply, deleteQuickReply } from '@/lib/services/chat';
import { toast } from 'sonner';
import { Tooltip } from '@/components/ui/tooltip';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { QUICK_REPLY_VARS } from '@/lib/chat/quick-reply-vars';
import { formatFileSize } from '@/lib/chat/outbound-parts';

const FILE_ACCEPT = 'application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip';
const MAX_FILE_MB = 25;

interface QuickReplyDialogProps {
  open: boolean;
  onClose: () => void;
  /** resolve variables for this room (preview shows the real text) */
  resolveText?: (text: string) => string;
  /** send immediately */
  onSendNow: (reply: ChatQuickReply) => void;
  /** put into the composer to edit before sending */
  onInsert: (reply: ChatQuickReply) => void;
}

const replyImages = (r: ChatQuickReply) => (r.images?.length ? r.images : r.imageUrl ? [r.imageUrl] : []);

async function uploadToChatMedia(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  form.append('bucket', 'chat-media');
  const res = await authFetch('/api/upload', { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${file.name}: ${data.error || 'อัปโหลดไม่สำเร็จ'}`);
  return data.url;
}

export function QuickReplyDialog({ open, onClose, resolveText = (t) => t, onSendNow, onInsert }: QuickReplyDialogProps) {
  const [replies, setReplies] = useState<ChatQuickReply[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'list' | 'form' | 'preview'>('list');
  const [editingReply, setEditingReply] = useState<ChatQuickReply | null>(null);
  const [previewReply, setPreviewReply] = useState<ChatQuickReply | null>(null);
  const confirm = useConfirm();

  const loadReplies = useCallback(async () => {
    setLoading(true);
    try { setReplies(await getQuickReplies()); } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (open) { loadReplies(); setMode('list'); setSearch(''); setEditingReply(null); setPreviewReply(null); }
  }, [open, loadReplies]);

  const handleDelete = async (reply: ChatQuickReply, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!(await confirm({ title: `ลบ "${reply.title}"?`, destructive: true }))) return;
    try {
      await deleteQuickReply(reply.id);
      setReplies(prev => prev.filter(r => r.id !== reply.id));
      toast.success('ลบแล้ว');
    } catch { toast.error('ลบไม่สำเร็จ'); }
  };

  const filtered = replies.filter(r => {
    if (!search) return true;
    const q = search.toLowerCase();
    return r.title.toLowerCase().includes(q) || r.content.toLowerCase().includes(q);
  });

  const finish = (fn: (r: ChatQuickReply) => void, r: ChatQuickReply) => {
    onClose();
    setTimeout(() => fn(r), 50);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-3 flex-shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-amber-500" />
            {mode === 'list' ? 'ข้อความสำเร็จรูป' : mode === 'preview' ? 'ตัวอย่างก่อนส่ง' : editingReply ? 'แก้ไขข้อความสำเร็จรูป' : 'สร้างข้อความสำเร็จรูป'}
          </DialogTitle>
        </DialogHeader>

        {mode === 'preview' && previewReply ? (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-3 min-h-0">
              <p className="text-sm text-gray-400 text-center mb-3">ข้อความที่จะส่ง (แทนค่าตัวแปรแล้ว)</p>
              <div className="space-y-2 max-w-[340px] ml-auto">
                {resolveText(previewReply.content).split('\n\n').filter(Boolean).map((block, i) => (
                  <div key={i} className="bg-blue-500 text-white px-4 py-2.5 rounded-2xl rounded-tr-md text-base whitespace-pre-wrap">
                    {block}
                  </div>
                ))}
                {replyImages(previewReply).map((img, i) => (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img key={`img-${i}`} src={img} alt="" className="rounded-2xl rounded-tr-md max-w-full border" />
                ))}
                {(previewReply.files || []).map((f, i) => (
                  <FileChip key={`f-${i}`} file={f} />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 px-5 py-3 border-t bg-white dark:bg-slate-900 flex-shrink-0">
              <Button variant="ghost" onClick={() => setMode('list')}>กลับ</Button>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => finish(onInsert, previewReply)}>
                  <Pencil className="h-4 w-4" /> แก้ก่อนส่ง
                </Button>
                <Button onClick={() => finish(onSendNow, previewReply)}>
                  <Send className="h-4 w-4" /> ส่งเลย
                </Button>
              </div>
            </div>
          </>
        ) : mode === 'list' ? (
          <>
            <div className="px-5 pb-3 flex gap-2 flex-shrink-0">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input type="search" name="quick-reply-search" autoComplete="off" autoCorrect="off" enterKeyHint="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหาข้อความสำเร็จรูป..." className="pl-9" />
              </div>
              <Button onClick={() => { setEditingReply(null); setMode('form'); }} variant="outline" className="shrink-0">
                <Plus className="h-4 w-4" /> เพิ่ม
              </Button>
            </div>
            <p className="px-5 pb-2 text-sm text-gray-400">เคล็ดลับ: พิมพ์ <span className="font-mono">/ชื่อ</span> ในช่องแชทเพื่อเรียกได้ทันที</p>

            <div className="flex-1 overflow-y-auto px-3 pb-4 min-h-0">
              {loading && replies.length === 0 ? (
                <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
              ) : filtered.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Zap className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                  <p className="text-base">{replies.length === 0 ? 'ยังไม่มีข้อความสำเร็จรูป' : 'ไม่พบผลลัพธ์'}</p>
                  {replies.length === 0 && (
                    <Button variant="outline" className="mt-3" onClick={() => { setEditingReply(null); setMode('form'); }}>
                      <Plus className="h-4 w-4" /> สร้างอันแรก
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  {filtered.map(reply => {
                    const imgs = replyImages(reply);
                    const files = reply.files || [];
                    return (
                      <div
                        key={reply.id}
                        className="group flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        onClick={() => { setPreviewReply(reply); setMode('preview'); }}
                      >
                        {imgs.length > 0 ? (
                          <div className="relative flex-shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={imgs[0]} alt="" className="w-12 h-12 rounded-lg object-cover border" />
                            {imgs.length > 1 && (
                              <span className="absolute -bottom-1 -right-1 bg-gray-800 text-white text-sm font-bold rounded-full min-w-6 h-6 px-1 flex items-center justify-center">
                                +{imgs.length - 1}
                              </span>
                            )}
                          </div>
                        ) : files.length > 0 ? (
                          <div className="w-12 h-12 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0 border border-red-100">
                            <FileText className="h-5 w-5 text-red-500" />
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-amber-50 to-orange-50 flex items-center justify-center flex-shrink-0 border border-amber-100">
                            <Zap className="h-5 w-5 text-amber-400" />
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <p className="text-base font-semibold text-gray-900 dark:text-white truncate">{reply.title}</p>
                          <p className="text-sm text-gray-500 line-clamp-2 leading-relaxed">{reply.content}</p>
                          {files.length > 0 && (
                            <p className="text-sm text-red-600 mt-0.5 truncate">📄 {files.map(f => f.name).join(', ')}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                          <Tooltip label="แก้ไข"><Button size="icon" variant="ghost" className="text-gray-400 hover:text-blue-500 hover:bg-blue-50"
                            onClick={(e) => { e.stopPropagation(); setEditingReply(reply); setMode('form'); }}>
                            <Pencil className="h-4 w-4" />
                          </Button></Tooltip>
                          <Tooltip label="ลบ"><Button size="icon" variant="ghost" className="text-gray-400 hover:text-red-500 hover:bg-red-50"
                            onClick={(e) => handleDelete(reply, e)}>
                            <Trash2 className="h-4 w-4" />
                          </Button></Tooltip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <QuickReplyForm
            reply={editingReply}
            onBack={() => { setMode('list'); setEditingReply(null); }}
            onSaved={() => { setMode('list'); setEditingReply(null); loadReplies(); }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FileChip({ file, onRemove }: { file: { name: string; size?: number; url?: string }; onRemove?: () => void }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border bg-white dark:bg-slate-800 px-3 py-2">
      <FileText className="h-5 w-5 text-red-500 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{file.name}</p>
        {file.size ? <p className="text-sm text-gray-400">{formatFileSize(file.size)}</p> : null}
      </div>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label="เอาออก" className="text-gray-400 hover:text-red-500 p-1 rounded hover:bg-red-50">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

// ==================== Add/Edit Form ====================

function QuickReplyForm({
  reply,
  onBack,
  onSaved,
}: {
  reply: ChatQuickReply | null;
  onBack: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!reply;
  const [title, setTitle] = useState(reply?.title || '');
  const [contentBlocks, setContentBlocks] = useState<string[]>(reply?.content ? reply.content.split('\n\n') : ['']);
  const [images, setImages] = useState<{ url: string; file?: File }[]>((reply?.images || []).map(url => ({ url })));
  const [files, setFiles] = useState<(QuickReplyFile & { file?: File })[]>(reply?.files || []);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [activeBlock, setActiveBlock] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const blockRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const savingRef = useRef(false);

  const updateContentBlock = (i: number, val: string) =>
    setContentBlocks(prev => prev.map((v, idx) => (idx === i ? val : v)));

  /** Insert a variable token at the cursor of the last-focused block */
  const insertVar = (token: string) => {
    const i = Math.min(activeBlock, contentBlocks.length - 1);
    const ta = blockRefs.current[i];
    const cur = contentBlocks[i] || '';
    const start = ta?.selectionStart ?? cur.length;
    const end = ta?.selectionEnd ?? cur.length;
    updateContentBlock(i, cur.slice(0, start) + token + cur.slice(end));
    requestAnimationFrame(() => {
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const processFiles = (list: FileList | File[]) => {
    for (const file of Array.from(list)) {
      if (file.type.startsWith('image/')) {
        if (file.size > 5 * 1024 * 1024) { toast.error(`${file.name} เกิน 5MB`); continue; }
        setImages(prev => [...prev, { url: URL.createObjectURL(file), file }]);
      } else {
        if (file.size > MAX_FILE_MB * 1024 * 1024) { toast.error(`${file.name} เกิน ${MAX_FILE_MB}MB`); continue; }
        setFiles(prev => [...prev, { url: '', name: file.name, size: file.size, file }]);
      }
    }
  };

  const removeImage = (i: number) => {
    setImages(prev => {
      const removed = prev[i];
      if (removed.file) URL.revokeObjectURL(removed.url);
      return prev.filter((_, idx) => idx !== i);
    });
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    if (!title.trim()) { toast.error('กรุณากรอกชื่อ'); return; }
    const joinedContent = contentBlocks.map(b => b.trim()).filter(Boolean).join('\n\n');
    if (!joinedContent) { toast.error('กรุณากรอกข้อความอย่างน้อย 1 ข้อความ'); return; }

    savingRef.current = true;
    setSaving(true);
    try {
      const uploadedUrls = await Promise.all(images.map(img => (img.file ? uploadToChatMedia(img.file) : img.url)));
      const savedFiles: QuickReplyFile[] = await Promise.all(files.map(async f => ({
        url: f.file ? await uploadToChatMedia(f.file) : f.url,
        name: f.name,
        size: f.size,
      })));

      const payload = { title: title.trim(), content: joinedContent, images: uploadedUrls, files: savedFiles };
      if (isEdit && reply) {
        await updateQuickReply(reply.id, payload);
        toast.success('บันทึกแล้ว');
      } else {
        await createQuickReply(payload);
        toast.success('สร้างข้อความสำเร็จรูปแล้ว');
      }
      onSaved();
    } catch (error: any) {
      toast.error(error.message || 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
      savingRef.current = false;
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-4">
      <div className="space-y-1.5">
        <Label className="text-base font-medium">ชื่อ (ใช้พิมพ์ /ชื่อ ในแชท) *</Label>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น ทักทาย, ตารางเรียน, ราคาคอร์ส" />
      </div>

      <div className="space-y-2">
        <Label className="text-base font-medium">ข้อความ *</Label>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm text-gray-500">แทรกตัวแปร:</span>
          {QUICK_REPLY_VARS.map(v => (
            <Tooltip key={v.token} label={v.hint}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertVar(v.token)}
                className="pill bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-300"
              >
                + {v.label}
              </button>
            </Tooltip>
          ))}
        </div>
        {contentBlocks.map((block, i) => (
          <div key={i} className="relative">
            <Textarea
              ref={(el) => { blockRefs.current[i] = el; }}
              value={block}
              onFocus={() => setActiveBlock(i)}
              onChange={(e) => updateContentBlock(i, e.target.value)}
              placeholder={i === 0 ? 'เช่น สวัสดีค่ะคุณ{{ชื่อผู้ปกครอง}} ...' : 'ข้อความถัดไป (ส่งเป็นอีกบับเบิล)...'}
              rows={3}
            />
            {contentBlocks.length > 1 && (
              <button
                type="button"
                aria-label="ลบข้อความนี้"
                onClick={() => setContentBlocks(prev => prev.filter((_, idx) => idx !== i))}
                className="absolute top-1.5 right-1.5 text-gray-400 hover:text-red-500 p-1 rounded hover:bg-red-50"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setContentBlocks(prev => [...prev, ''])}>
          <Plus className="h-4 w-4" /> เพิ่มข้อความ
        </Button>
      </div>

      {/* Images */}
      <div className="space-y-2">
        <Label className="text-base font-medium">รูปภาพ</Label>
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden"
          onChange={(e) => { if (e.target.files?.length) processFiles(e.target.files); e.target.value = ''; }}
        />
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {images.map((img, i) => (
              <div key={i} className="relative group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt="" className="w-16 h-16 rounded-lg object-cover border" />
                <button type="button" aria-label="เอาออก" onClick={() => removeImage(i)}
                  className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center shadow">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) processFiles(e.dataTransfer.files); }}
          onClick={() => fileRef.current?.click()}
          className={`flex flex-col items-center gap-1 py-4 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
            dragging ? 'border-amber-400 bg-amber-50' : 'border-gray-300 hover:border-amber-400 hover:bg-amber-50/50'
          }`}
        >
          <ImagePlus className={`h-6 w-6 ${dragging ? 'text-amber-500' : 'text-gray-400'}`} />
          <p className="text-sm text-gray-500">คลิกหรือลากรูป / PDF มาวาง (หลายไฟล์ได้)</p>
        </div>
      </div>

      {/* Files */}
      <div className="space-y-2">
        <Label className="text-base font-medium">ไฟล์แนบ (PDF, Word, Excel …)</Label>
        <input ref={docRef} type="file" accept={FILE_ACCEPT} multiple className="hidden"
          onChange={(e) => { if (e.target.files?.length) processFiles(e.target.files); e.target.value = ''; }}
        />
        {files.map((f, i) => (
          <FileChip key={i} file={f} onRemove={() => setFiles(prev => prev.filter((_, idx) => idx !== i))} />
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => docRef.current?.click()}>
          <Paperclip className="h-4 w-4" /> แนบไฟล์
        </Button>
        <p className="text-sm text-gray-400">LINE ส่งไฟล์ตรง ๆ ไม่ได้ ระบบจะส่งเป็นการ์ดพร้อมปุ่ม &quot;เปิดไฟล์&quot; ให้ผู้ปกครองกด</p>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onBack} disabled={saving}>กลับ</Button>
        <Button onClick={handleSave} disabled={saving || !title.trim()}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {isEdit ? 'บันทึก' : 'สร้าง'}
        </Button>
      </div>
    </div>
  );
}
