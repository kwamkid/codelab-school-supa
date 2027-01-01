'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Loader2 } from 'lucide-react';
import { PasswordLogin } from '@/components/auth/password-login';
import { GoogleIcon } from '@/components/ui/google-icon';
import { useAuth } from '@/hooks/useSupabaseAuth';

// Password login is disabled — sign-in is Google-only.
// Flip to true to bring back the email/password form + reset-password flow.
const SHOW_PASSWORD_LOGIN = false;

const DENIED: Record<string, string> = {
  inactive: 'บัญชีนี้ถูกระงับการใช้งาน ติดต่อผู้ดูแลระบบนะครับ',
  default: 'บัญชีนี้ยังไม่มีสิทธิ์เข้าใช้งาน ติดต่อผู้ดูแลระบบนะครับ',
};

/**
 * Brand book look: flat CodeLab red, white logo with no plate, CodeLab Man turned towards the
 * words, one button. White text on this red only from 24px up, so anything smaller sits on white.
 */
export default function LoginPage() {
  const { signInWithGoogle, user } = useAuth();
  const router = useRouter();
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(false);
  // Back from Google (the URL carries the auth code): keep the same screen with a
  // waiting line instead of flashing the button again.
  const [returning, setReturning] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('code') || window.location.hash.includes('access_token')) setReturning(true);
    // The auth guard bounced this account (not a member / deactivated)
    try {
      const denied = sessionStorage.getItem('auth_denied');
      if (denied) {
        sessionStorage.removeItem('auth_denied');
        setError(DENIED[denied] ?? DENIED.default);
      }
    } catch { /* storage blocked */ }
  }, []);

  useEffect(() => {
    if (user) router.push('/dashboard');
  }, [user, router]);

  const handleGoogle = async () => {
    setError('');
    setConnecting(true);
    try {
      await signInWithGoogle(); // leaves for Google on success
    } catch (err) {
      console.error('Google sign in error:', err);
      setError('ต่อกับ Google ไม่สำเร็จ ลองอีกครั้งนะครับ');
      setConnecting(false);
    }
  };

  const waiting = returning || !!user;

  return (
    <main className="login-page">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="CodeLab" className="login-logo" />

      <div className="login-copy">
        <h1 className="login-title">
          สวัสดีครับ<br />วันนี้สอนอะไรกันดี
        </h1>

        {waiting ? (
          <p className="login-wait" role="status">
            <Loader2 className="size-7 animate-spin" />
            กำลังเข้าสู่ระบบ
          </p>
        ) : (
          <>
            {error && (
              <p className="login-note" role="alert">
                <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
                {error}
              </p>
            )}
            {SHOW_PASSWORD_LOGIN && <PasswordLogin onError={setError} />}
            <button type="button" className="login-google" onClick={handleGoogle} disabled={connecting}>
              {connecting ? <Loader2 className="size-5 animate-spin" /> : <GoogleIcon />}
              {connecting ? 'กำลังเปิด Google' : 'เข้าสู่ระบบด้วย Google'}
            </button>
          </>
        )}
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/man/hello.svg" alt="" className="login-man" />
    </main>
  );
}
