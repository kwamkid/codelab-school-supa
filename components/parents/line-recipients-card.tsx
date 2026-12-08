'use client';

// ผู้รับแจ้งเตือน LINE เพิ่มเติมของครอบครัว (พ่อ/แม่คนที่ 2) — ฝั่งแอดมิน
// เป็น DetailSection ใน DetailPanel ข้างของหน้าผู้ปกครอง (ใต้ "การเชื่อมต่อ LINE"). อ่าน/เขียนผ่าน adminMutation
// (ตาราง parent_line_recipients เป็น service-role only). สร้างคำเชิญ → ได้ลิงก์ +
// QR ให้ผู้รับสแกน/กดใน LINE ของตัวเอง (flow ตอบรับเดียวกับที่ผู้ปกครองเชิญกันเอง)

import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { DetailSection, DetailRows, DetailRow } from '@/components/ui/detail-panel';
import { ParentInfo } from '@/components/ui/person-info';
import { Pill } from '@/components/ui/pill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Bell, Copy, Check, Loader2, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Tooltip } from '@/components/ui/tooltip';
import { adminMutation } from '@/lib/admin-mutation';
import { parentLiffUrl } from '@/lib/line/liff-id';

interface RecipientRow {
  id: string;
  label: string | null;
  line_user_id: string | null;
  display_name: string | null;
  picture_url: string | null;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  invite_token: string | null;
  invite_expires_at: string | null;
  accepted_at: string | null;
  is_active: boolean;
}

function generateToken(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let token = '';
  for (let i = 0; i < 32; i++) token += chars.charAt(Math.floor(Math.random() * chars.length));
  return token;
}

const inviteUrlOf = (token: string) => parentLiffUrl(`?recipientInvite=${token}`);

export function LineRecipientsCard({ parentId }: { parentId: string }) {
  const [rows, setRows] = useState<RecipientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await adminMutation<RecipientRow[]>({
        table: 'parent_line_recipients',
        operation: 'select',
        match: { parent_id: parentId },
        options: { order: 'created_at' },
      });
      setRows((data || []).filter((r) => r.is_active));
    } catch (e) {
      console.error('load recipients failed:', e);
    } finally {
      setLoading(false);
    }
  }, [parentId]);

  useEffect(() => { load(); }, [load]);

  const now = new Date();
  const visible = rows.filter(
    (r) => r.accepted_at || !r.invite_expires_at || new Date(r.invite_expires_at) >= now
  );

  const createInvite = async () => {
    setCreating(true);
    try {
      const token = generateToken();
      await adminMutation({
        table: 'parent_line_recipients',
        operation: 'insert',
        data: {
          parent_id: parentId,
          label: label.trim() || null,
          invite_token: token,
          invite_expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
        },
      });
      setLabel('');
      setQrToken(token);
      await load();
      toast.success('สร้างคำเชิญแล้ว — ส่งลิงก์หรือให้สแกน QR ได้เลย');
    } catch (e: any) {
      toast.error(e?.message || 'สร้างคำเชิญไม่สำเร็จ');
    } finally {
      setCreating(false);
    }
  };

  const copyInvite = async (r: RecipientRow) => {
    if (!r.invite_token) return;
    await navigator.clipboard.writeText(inviteUrlOf(r.invite_token));
    setCopiedId(r.id);
    setTimeout(() => setCopiedId(null), 2000);
    toast.success('คัดลอกลิงก์เชิญแล้ว');
  };

  const remove = async (r: RecipientRow) => {
    setRemovingId(r.id);
    try {
      await adminMutation({
        table: 'parent_line_recipients',
        operation: 'delete',
        match: { id: r.id },
      });
      setRows((prev) => prev.filter((x) => x.id !== r.id));
      if (qrToken && r.invite_token === qrToken) setQrToken(null);
      toast.success('ลบผู้รับการแจ้งเตือนแล้ว');
    } catch (e: any) {
      toast.error(e?.message || 'ลบไม่สำเร็จ');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <DetailSection title="ผู้รับการแจ้งเตือนเพิ่มเติม" icon={Bell}>
      <p className="text-gray-500">
        ทุกคนในรายการนี้ได้รับแจ้งเตือน LINE เหมือนผู้ปกครองหลัก และใช้ portal ได้เต็ม
        (ดูตารางเรียน แจ้งลา ดูผลการเรียน) — ข้อมูลนักเรียนยังยึดของผู้ปกครองหลัก
      </p>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        </div>
      ) : (
        <>
          {visible.length > 0 && (
            <DetailRows>
              {visible.map((r) => (
                <DetailRow
                  key={r.id}
                  dotClassName={r.accepted_at ? 'bg-green-500' : 'bg-amber-500'}
                  right={
                    <div className="flex items-center">
                      {!r.accepted_at && (
                        <Tooltip label="คัดลอกลิงก์เชิญ">
                          <Button variant="ghost" size="icon" aria-label="คัดลอกลิงก์เชิญ" onClick={() => copyInvite(r)}>
                            {copiedId === r.id ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                          </Button>
                        </Tooltip>
                      )}
                      <Tooltip label="ลบผู้รับ">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="ลบผู้รับ"
                          className="text-red-500"
                          disabled={removingId === r.id}
                          onClick={() => remove(r)}
                        >
                          {removingId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        </Button>
                      </Tooltip>
                    </div>
                  }
                >
                  <ParentInfo
                    name={r.full_name || r.display_name || r.label || 'รอตอบรับคำเชิญ'}
                    phone={r.phone}
                    imageUrl={r.picture_url}
                    show={['phone']}
                  />
                  <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
                    {!r.accepted_at && <Pill tone="amber" size="sm">รอตอบรับ</Pill>}
                    <span className="min-w-0 break-words">
                      {r.accepted_at
                        ? [r.label, r.full_name && r.display_name ? `LINE: ${r.display_name}` : null]
                            .filter(Boolean)
                            .join(' · ') || 'รับการแจ้งเตือนแล้ว'
                        : 'ลิงก์อายุ 3 วัน'}
                    </span>
                  </div>
                  {/* อีเมลที่ผู้รับกรอกเองในหน้า portal — ติดต่อกลับได้ */}
                  {r.email && <p className="text-sm text-gray-600 break-all">{r.email}</p>}
                  {r.accepted_at && !r.phone && (
                    <p className="text-sm text-amber-600">ยังไม่ได้กรอกเบอร์ติดต่อ</p>
                  )}
                </DetailRow>
              ))}
            </DetailRows>
          )}

          {/* QR ของคำเชิญที่เพิ่งสร้าง — ให้พ่อ/แม่สแกนจากมือถือ (เปิดใน LINE) */}
          {qrToken && (
            <div className="text-center space-y-2 py-2">
              <QRCodeSVG value={inviteUrlOf(qrToken)} size={160} className="mx-auto" />
              <p className="text-sm text-gray-500">
                ให้ผู้รับสแกน QR นี้ด้วยมือถือ (เปิดผ่านแอป LINE) เพื่อตอบรับ
              </p>
              <Button variant="ghost" onClick={() => setQrToken(null)}>
                ปิด QR
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="ป้ายชื่อ เช่น พ่อ / แม่ (ไม่บังคับ)"
            />
            <Button variant="outline" className="w-full" disabled={creating} onClick={createInvite}>
              {creating
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : (<><UserPlus className="h-4 w-4" />สร้างคำเชิญ</>)}
            </Button>
          </div>
        </>
      )}
    </DetailSection>
  );
}
