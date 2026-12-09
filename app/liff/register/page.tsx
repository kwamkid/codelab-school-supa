'use client';

// LIFF parent signup — the form lives in components/liff/register-form.tsx (shared with the admin
// test page app/form-test/register); this page wires it to LINE + /api/liff/register.

import { Loader2 } from 'lucide-react';
import { LiffProvider, useLiff } from '@/components/liff/liff-provider';
import { liffFetch } from '@/lib/line/liff-fetch';
import { RegisterForm } from '@/components/liff/register-form';

function LiffRegisterContent() {
  const { profile, isLoggedIn, isLoading: liffLoading } = useLiff();

  if (liffLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  const lineUserId = isLoggedIn ? profile?.userId : undefined;
  return (
    <RegisterForm
      ready
      prefill={{ parentName: profile?.displayName || '' }}
      // Not in LINE / not logged in → just show the form. LINE-verified route (anon reads of parents are closed)
      loadParent={
        lineUserId
          ? async () => (await liffFetch<{ parent: any }>('/api/liff/profile', { lineUserId })).parent || null
          : undefined
      }
      submit={(payload) =>
        // LIFF parents can't use /api/admin/mutation (staff-only) → /api/liff/register
        // (service role, scoped to the verified LINE id).
        liffFetch('/api/liff/register', {
          lineUserId: profile?.userId,
          ...payload,
          lineDisplayName: profile?.displayName || null,
          linePictureUrl: profile?.pictureUrl || null,
        })
      }
    />
  );
}

export default function LiffRegisterPage() {
  return (
    <LiffProvider>
      <LiffRegisterContent />
    </LiffProvider>
  );
}
