'use client';

import { useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useSupabaseAuth';
import { getClient } from '@/lib/supabase/client';

const errorText = (err: unknown) => (err instanceof Error ? err.message : '');

function signInError(message: string) {
  if (/Invalid login credentials|invalid_credentials/.test(message)) return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
  if (message.includes('Email not confirmed')) return 'กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ';
  if (message === 'บัญชีถูกระงับการใช้งาน') return message;
  return 'เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้งนะครับ';
}

/** Email + password sign-in with "forgot password". Off by default: see SHOW_PASSWORD_LOGIN on the login page. */
export function PasswordLogin({ onError }: { onError: (message: string) => void }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError('');
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (err) {
      onError(signInError(errorText(err)));
    } finally {
      setBusy(false);
    }
  };

  const sendReset = async () => {
    if (!email) return void toast.error('กรุณากรอกอีเมล');
    setBusy(true);
    try {
      const { error } = await getClient().auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success('ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลแล้ว');
      setResetOpen(false);
    } catch (err) {
      toast.error(errorText(err).includes('invalid') ? 'รูปแบบอีเมลไม่ถูกต้อง' : 'ส่งไม่สำเร็จ ลองอีกครั้งนะครับ');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-note">
      <form onSubmit={submit} className="w-full space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">อีเมล</Label>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={busy} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">รหัสผ่าน</Label>
          <div className="flex gap-2">
            <Input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required disabled={busy} />
            <Button type="button" variant="ghost" size="icon" aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'} onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />}เข้าสู่ระบบ</Button>
          <Button type="button" variant="ghost" onClick={() => setResetOpen(true)}>ลืมรหัสผ่าน</Button>
        </div>
      </form>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ลืมรหัสผ่าน</DialogTitle>
            <DialogDescription>กรอกอีเมลที่ใช้สมัคร ระบบจะส่งลิงก์ตั้งรหัสผ่านใหม่ไปให้</DialogDescription>
          </DialogHeader>
          <Input type="email" aria-label="อีเมล" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
          <Button onClick={sendReset} disabled={busy}>{busy && <Loader2 className="animate-spin" />}ส่งลิงก์</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
