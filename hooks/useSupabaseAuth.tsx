'use client';

import { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { User as SupabaseUser, Session, SupabaseClient } from '@supabase/supabase-js';
import { getClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { Database } from '@/types/supabase';

// Extended User type for Firebase compatibility (adds uid as alias for id)
export interface User extends SupabaseUser {
  uid: string; // Alias for id (Firebase compatibility)
  photoURL?: string | null; // Alias for user_metadata.avatar_url
  displayName?: string | null; // Alias for user_metadata.display_name or email
}

// Helper to convert Supabase user to our compatible User type
function toCompatibleUser(supabaseUser: SupabaseUser | null): User | null {
  if (!supabaseUser) return null;
  return {
    ...supabaseUser,
    uid: supabaseUser.id, // Add uid alias
    photoURL: supabaseUser.user_metadata?.avatar_url || null,
    displayName: supabaseUser.user_metadata?.display_name || supabaseUser.email || null,
  };
}

// Types matching the actual admin_users table schema
interface AdminUserData {
  id: string;
  auth_user_id: string | null;
  email: string;
  display_name: string;
  role: 'super_admin' | 'branch_admin' | 'teacher';
  branch_ids: string[];
  teacher_id: string | null;
  // Flat permission columns (not nested object)
  can_manage_users: boolean | null;
  can_manage_settings: boolean | null;
  can_view_reports: boolean | null;
  can_manage_all_branches: boolean | null;
  is_active: boolean;
  created_at: string;
  created_by: string;
  updated_at: string | null;
  updated_by: string | null;
}

interface TeacherData {
  id: string;
  name: string;
  nickname: string;
  email: string | null;
  phone: string | null;
  line_id: string | null;
  specialties: string[];
  available_branches: string[];
  is_active: boolean;
}

// Mapped types for compatibility with existing code
export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'branch_admin' | 'teacher';
  branchIds: string[];
  teacherId?: string;
  permissions?: {
    canManageUsers?: boolean;
    canManageSettings?: boolean;
    canViewReports?: boolean;
    canManageAllBranches?: boolean;
  };
  isActive: boolean;
  createdAt: Date;
  createdBy: string;
  updatedAt?: Date;
  updatedBy?: string;
}

export interface Teacher {
  id: string;
  name: string;
  nickname: string;
  email?: string;
  phone?: string;
  lineId?: string;
  specialties: string[];
  availableBranches: string[];
  isActive: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  adminUser: AdminUser | null;
  teacher: Teacher | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  canAccessBranch: (branchId: string) => boolean;
  isSuperAdmin: () => boolean;
  isBranchAdmin: () => boolean;
  canManageSettings: () => boolean;
  isTeacher: () => boolean;
}

type AccessStatus = 'ok' | 'inactive' | 'not_found';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Helper to map Supabase admin user to our AdminUser type
function mapAdminUser(data: AdminUserData): AdminUser {
  return {
    id: data.id,
    email: data.email,
    displayName: data.display_name,
    role: data.role,
    branchIds: data.branch_ids || [],
    teacherId: data.teacher_id || undefined,
    // Map flat permission columns to nested object
    permissions: {
      canManageUsers: data.can_manage_users ?? false,
      canManageSettings: data.can_manage_settings ?? false,
      canViewReports: data.can_view_reports ?? false,
      canManageAllBranches: data.can_manage_all_branches ?? false,
    },
    isActive: data.is_active,
    createdAt: new Date(data.created_at),
    createdBy: data.created_by,
    updatedAt: data.updated_at ? new Date(data.updated_at) : undefined,
    updatedBy: data.updated_by || undefined,
  };
}

// Helper to map Supabase teacher to our Teacher type
function mapTeacher(data: TeacherData): Teacher {
  return {
    id: data.id,
    name: data.name,
    nickname: data.nickname,
    email: data.email || undefined,
    phone: data.phone || undefined,
    lineId: data.line_id || undefined,
    specialties: data.specialties || [],
    availableBranches: data.available_branches || [],
    isActive: data.is_active,
  };
}

export function SupabaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  // The lookup in flight. getSession() and onAuthStateChange both ask on every page load:
  // the second caller must wait for the same answer, not report 'ok' before adminUser is set
  // (that ended `loading` early and flashed "no permission").
  const lookupRef = useRef<{ email: string; result: Promise<AccessStatus> } | null>(null);
  const loadedEmailRef = useRef<string | null>(null);

  // Load teacher data helper
  const loadTeacherData = useCallback(async (client: SupabaseClient<Database>, teacherId: string) => {
    try {
      const { data, error } = await client
        .from('teachers')
        .select('*')
        .eq('id', teacherId)
        .single();

      if (!error && data) {
        setTeacher(mapTeacher(data as unknown as TeacherData));
      }
    } catch (error) {
      console.error('Error loading teacher data:', error);
    }
  }, []);

  // Load admin user data from Supabase.
  // Returns an access status so the caller can enforce the membership guard:
  //   'ok'        → email found in admin_users AND is_active
  //   'inactive'  → email found but is_active = false (does NOT set adminUser)
  //   'not_found' → email not in admin_users at all
  const loadAdminUser = useCallback(async (
    client: SupabaseClient<Database>,
    authUserId: string,
    userEmail?: string,
    accessToken?: string
  ): Promise<AccessStatus> => {
    try {
      // Use provided email or fetch it
      let email = userEmail;

      if (!email) {
        const { data: userData } = await client.auth.getUser();
        email = userData?.user?.email;
      }

      if (!email) {
        console.error('[loadAdminUser] No user email found');
        return 'not_found';
      }

      const emailLower = email.toLowerCase();

      // Skip if already loaded for this email (already confirmed active)
      if (loadedEmailRef.current === emailLower) {
        return 'ok';
      }

      if (lookupRef.current?.email === emailLower) {
        return await lookupRef.current.result;
      }

      const lookup = async (): Promise<AccessStatus> => {
        // Token passed explicitly: this runs inside onAuthStateChange, where
        // awaiting supabase.auth.getSession() (authFetch) can deadlock.
        const response = await fetch(
          `/api/auth/lookup?email=${encodeURIComponent(emailLower)}`,
          { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} }
        );

        if (!response.ok) {
          console.error('[loadAdminUser] Fetch error:', response.status);
          return 'not_found';
        }

        const adminData = (await response.json())?.[0];
        if (!adminData) {
          console.error('[loadAdminUser] No admin user found for email:', emailLower);
          return 'not_found';
        }

        // Reject deactivated accounts — do not expose admin data
        if (adminData.is_active === false) return 'inactive';

        // Signed out (or another account signed in) while waiting: drop this answer
        if (lookupRef.current !== entry) return 'ok';

        const mappedAdmin = mapAdminUser(adminData as unknown as AdminUserData);

        // Add default permissions for super_admin
        if (mappedAdmin.role === 'super_admin') {
          mappedAdmin.permissions = {
            canManageUsers: true,
            canManageSettings: true,
            canViewReports: true,
            canManageAllBranches: true,
            ...mappedAdmin.permissions
          };
        }

        setAdminUser(mappedAdmin);

        // Mark as successfully loaded only after setting admin user
        loadedEmailRef.current = emailLower;

        // Load teacher profile in the background — it's display-only data and must
        // never block auth init (a slow/blocked query here would hang the whole app).
        if (adminData.role === 'teacher' && adminData.teacher_id) {
          loadTeacherData(client, adminData.teacher_id).catch(() => {});
        }
        return 'ok';
      };

      const entry: { email: string; result: Promise<AccessStatus> } = { email: emailLower, result: Promise.resolve('ok') };
      lookupRef.current = entry;
      entry.result = lookup();
      try {
        return await entry.result;
      } finally {
        if (lookupRef.current === entry) lookupRef.current = null;
      }
    } catch (error) {
      console.error('Exception in loadAdminUser:', error);
      return 'not_found';
    }
  }, [loadTeacherData]);

  // Enforce the membership guard after a session is established.
  // Unauthorized (not in admin_users) or deactivated accounts are signed out
  // and bounced to /login. Skipped on /invite/* pages, where the invite landing
  // page is responsible for creating the admin_users record first.
  const enforceAccess = useCallback(async (
    client: SupabaseClient<Database>,
    status: AccessStatus
  ): Promise<boolean> => {
    if (status === 'ok') return true;

    const onInvitePage = typeof window !== 'undefined'
      && window.location.pathname.startsWith('/invite');
    if (onInvitePage) return true;

    try {
      sessionStorage.setItem('auth_denied', status);
    } catch { /* ignore */ }

    loadedEmailRef.current = null;
    lookupRef.current = null;
    setAdminUser(null);
    setTeacher(null);
    setUser(null);
    setSession(null);
    await client.auth.signOut();

    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
    return false;
  }, []);

  // Initialize auth state - only runs on client side
  useEffect(() => {
    let mounted = true;
    let supabase;

    // Reset refs on mount
    lookupRef.current = null;
    loadedEmailRef.current = null;

    try {
      supabase = getClient();
    } catch (error) {
      console.error('Failed to create Supabase client:', error);
      setLoading(false);
      return;
    }

    // Get initial session
    supabase.auth.getSession()
      .then(async ({ data: { session }, error }) => {
        if (!mounted) return;

        setSession(session);
        setUser(toCompatibleUser(session?.user ?? null));

        if (session?.user) {
          const status = await loadAdminUser(supabase, session.user.id, session.user.email, session.access_token);
          if (!mounted) return;
          const allowed = await enforceAccess(supabase, status);
          if (!allowed) return; // signed out + redirecting
        }

        if (!mounted) return;
        setLoading(false);
      })
      .catch((err) => {
        if (!mounted) return;
        console.error('getSession failed:', err);
        setLoading(false);
      });

    // Listen for auth changes
    const handleAuthChange = async (session: Session | null) => {
      if (!mounted) return;

      setSession(session);
      setUser(toCompatibleUser(session?.user ?? null));

      if (session?.user) {
        const status = await loadAdminUser(supabase, session.user.id, session.user.email, session.access_token);
        if (!mounted) return;
        const allowed = await enforceAccess(supabase, status);
        if (!allowed) return; // signed out + redirecting
      } else {
        setAdminUser(null);
        setTeacher(null);
      }

      setLoading(false);
    };

    // Supabase awaits this callback while it holds the auth lock shared by all tabs.
    // Never await in it (signOut() here would wait for itself forever): run after it returns.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => { handleAuthChange(session); }, 0);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Empty deps - only run once on mount

  const signIn = useCallback(async (email: string, password: string) => {
    const supabase = getClient();
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        throw error;
      }

      if (data.user) {
        // Check if user is active admin via API route (bypasses RLS)
        const checkRes = await fetch('/api/auth/lookup', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
          },
          body: JSON.stringify({ authUserId: data.user.id, email: email.toLowerCase() }),
        });
        const adminCheck = await checkRes.json();

        if (adminCheck.is_active === false) {
          await supabase.auth.signOut();
          throw new Error('บัญชีถูกระงับการใช้งาน');
        }

        router.push('/dashboard');
      }
    } catch (error: any) {
      console.error('Sign in error:', error);
      throw error;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // router is used but stable in Next.js

  const signInWithGoogle = useCallback(async () => {
    const supabase = getClient();
    // PKCE flow: Google redirects to Supabase callback, then back here.
    // The browser client (detectSessionInUrl) exchanges the code on return,
    // onAuthStateChange fires → loadAdminUser runs → login page redirects.
    // Force https so the PKCE verifier + returned session share this page's origin
    // (an http→https flip mid-flow strands the session on the wrong origin).
    const origin = window.location.origin.replace(/^http:\/\//, 'https://');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${origin}/login`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    try {
      // Reset refs so next login will reload admin data
      loadedEmailRef.current = null;
      lookupRef.current = null;

      // Clear local state
      setAdminUser(null);
      setTeacher(null);
      setUser(null);
      setSession(null);

      // Sign out from Supabase (invalidates session)
      const supabase = getClient();
      await supabase.auth.signOut();

      // Navigate to login
      router.push('/login');
    } catch (error) {
      console.error('Sign out error:', error);
      // Reset refs even on error
      loadedEmailRef.current = null;
      lookupRef.current = null;
      // Even if there's an error, still clear state and redirect
      setAdminUser(null);
      setTeacher(null);
      setUser(null);
      setSession(null);
      router.push('/login');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // router is used but stable in Next.js

  const canAccessBranch = useCallback((branchId: string) => {
    if (!adminUser) return false;
    if (adminUser.role === 'super_admin') return true;
    if (adminUser.branchIds.length === 0) return true; // empty = all branches
    return adminUser.branchIds.includes(branchId);
  }, [adminUser]);

  const isSuperAdmin = useCallback(() => {
    return adminUser?.role === 'super_admin';
  }, [adminUser]);

  const isBranchAdmin = useCallback(() => {
    return adminUser?.role === 'branch_admin';
  }, [adminUser]);

  const canManageSettings = useCallback(() => {
    if (!adminUser) return false;
    if (adminUser.role === 'super_admin') return true;
    return adminUser.permissions?.canManageSettings || false;
  }, [adminUser]);

  const isTeacher = useCallback(() => {
    return adminUser?.role === 'teacher';
  }, [adminUser]);

  const value = useMemo(() => ({
    user,
    session,
    adminUser,
    teacher,
    loading,
    signIn,
    signInWithGoogle,
    signOut,
    canAccessBranch,
    isSuperAdmin,
    isBranchAdmin,
    canManageSettings,
    isTeacher
  }), [user, session, adminUser, teacher, loading]); // Only primitive state, functions are stable via useCallback

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useSupabaseAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useSupabaseAuth must be used within a SupabaseAuthProvider');
  }
  return context;
}

// Re-export as useAuth for drop-in replacement
export { useSupabaseAuth as useAuth, SupabaseAuthProvider as AuthProvider };
