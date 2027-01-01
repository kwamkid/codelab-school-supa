'use client';

import { useCallback, useEffect, useRef, useState, useMemo, Suspense, ReactNode } from 'react';
import { isStandalone } from '@/lib/push/client';
import { authFetch } from '@/lib/auth-fetch';
import { canAccessRoute, routeRuleFor } from '@/lib/auth/route-access';
import { AccessDenied } from '@/components/auth/role-gate';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  LogOut,
  ChevronDown,
  ChevronRight,
  Loader2,
  Key,
  User as UserIcon,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowLeft,
  LayoutGrid,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { Tooltip } from '@/components/ui/tooltip';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { BranchProvider, useBranch } from '@/contexts/BranchContext';
import { BranchSelector } from '@/components/layout/branch-selector';
import { Loading, PageLoading } from '@/components/ui/loading';
import { getPendingMakeupCount } from '@/lib/services/makeup';
import { getNewTrialCount } from '@/lib/services/trial-bookings';
import { NotificationBell } from '@/components/layout/notification-bell';
import { useAppShellViewport } from '@/hooks/useAppShellViewport';
import { formatDate } from '@/lib/utils';
import { useChatUnreadTotal } from '@/hooks/useChatRealtime';
import { getClient } from '@/lib/supabase/client';
import { Badge } from '@/components/ui/badge';
import { NavCountsProvider } from '@/contexts/NavCountsContext';
import { AppMenuProvider } from '@/contexts/AppMenuContext';
import { AppHead } from '@/components/layout/app-head';
import { PageSlide } from '@/components/layout/page-slide';
import { buildNavigation, filterNavigation, menuHrefs, sidebarOfSet, type NavigationItem } from '@/components/layout/app-menu';
import { AppTabBar } from '@/components/layout/app-tab-bar';
import { PullToRefresh } from '@/components/layout/pull-to-refresh';
import { useAppBack } from '@/hooks/useAppBack';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { StalePageOverlay } from '@/components/ui/stale-page-overlay';
import { PrioritySection } from '@/components/layout/priority-section';
import { TeacherLineGate } from '@/components/teacher/line-gate';
import { useTeacherLineStatus } from '@/components/teacher/use-line-status';

// MenuLink props type
interface MenuLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  /** runs instead of going to href */
  stay?: () => void;
}

// Custom Link component with loading
const MenuLink = ({ href, children, className, onClick, stay }: MenuLinkProps) => {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const handleClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Allow open in new tab (ctrl/cmd+click, middle-click)
    if (e.ctrlKey || e.metaKey || e.button === 1) return;

    e.preventDefault();
    if (stay) { stay(); return; }

    // ถ้ากำลังอยู่ที่หน้าเดิมอยู่แล้ว ไม่ต้องทำอะไร
    if (pathname === href) {
      return;
    }

    setIsLoading(true);

    // Execute onClick if provided
    if (onClick) onClick();

    try {
      // Navigate
      await router.push(href);

      // Reset loading after navigation
      setTimeout(() => setIsLoading(false), 500);
    } catch (error) {
      console.error('Navigation error:', error);
      setIsLoading(false);
    }
  };

  return (
    <Link href={href} onClick={handleClick} className={className}>
      {isLoading ? (
        <div className="flex items-center text-white/70">
          <Loader2 className="mr-3 h-4 w-4 animate-spin" />
          <span>กำลังโหลด...</span>
        </div>
      ) : (
        children
      )}
    </Link>
  );
};

// Internal Layout Component ที่อยู่ใน BranchProvider
/** Side menu folds to icons while one of these is open. */
const WIDE_PAGES = ['/vexteam/builder'];

function AdminLayoutContent({ children }: { children: ReactNode }) {
  useAppShellViewport(); // frame = visible area (iOS keyboard) — hooks/useAppShellViewport.ts
  const { user, adminUser, signOut, loading: authLoading, isSuperAdmin, canManageSettings } = useAuth();
  const { selectedBranchId } = useBranch();
  const router = useRouter();
  const pathname = usePathname();
  // เช็คเฉพาะบัญชีครู — แอดมินไม่ต้องผูก LINE
  const lineStatus = useTeacherLineStatus(adminUser?.role === 'teacher');
  // Desktop: collapse sidebar to an icon rail (persisted)
  const [railSaved, setRailSaved] = useState<boolean>(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('sidebarCollapsed') === 'true';
    return false;
  });
  useEffect(() => {
    if (typeof window !== 'undefined') localStorage.setItem('sidebarCollapsed', String(railSaved));
  }, [railSaved]);
  // Pages that need the width start with the menu as a rail; opening it there does not change the saved choice
  const wantsWidth = WIDE_PAGES.some((p) => pathname.startsWith(p));
  const [railOpened, setRailOpened] = useState(false);
  useEffect(() => { if (!wantsWidth) setRailOpened(false); }, [wantsWidth]);
  const sidebarCollapsed = wantsWidth ? !railOpened : railSaved;
  const setSidebarCollapsed = (collapsed: boolean) => (wantsWidth ? setRailOpened(!collapsed) : setRailSaved(collapsed));
  const [expandedItems, setExpandedItems] = useState<string[]>([]);
  // on a page of an ownSidebar set the sidebar shows that set; "เมนูหลัก" goes back to the full menu until the next page
  const [wholeMenuAt, setWholeMenuAt] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);
  
  // Makeup badge state
  const [pendingMakeupCount, setPendingMakeupCount] = useState(0);
  
  // Trial booking badge state
  const [newTrialCount, setNewTrialCount] = useState(0);
  
  // Chat unread badge state

  // VEX pending practice-request badge state
  const [vexPendingCount, setVexPendingCount] = useState(0);
  // VEX overseas trips: transfer slips waiting for admin review
  const [tripSlipCount, setTripSlipCount] = useState(0);
  const [vexModelCount, setVexModelCount] = useState(0);
  // ติดตามลูกค้า: people not contacted yet (all 3 lists, selected branch)
  const [followupCount, setFollowupCount] = useState(0);

  // Notifications state

  // Load pending makeup count - realtime + fallback polling
  useEffect(() => {
    if (!user) return;

    const loadMakeupCount = async () => {
      try {
        const count = await getPendingMakeupCount(selectedBranchId);
        setPendingMakeupCount(count);
      } catch (error) {
        console.error('Error loading makeup count:', error);
      }
    };

    loadMakeupCount();

    // Fallback polling ทุก 5 นาที (มี realtime แล้วไม่ต้องถี่)
    const interval = setInterval(loadMakeupCount, 300000);

    // Listen for makeup changes from other components
    const handleMakeupChange = () => loadMakeupCount();
    window.addEventListener('makeup-changed', handleMakeupChange);

    // Realtime: refresh ทันทีเมื่อ makeup_classes มีการ INSERT/UPDATE
    const supabase = getClient();
    const channel = supabase
      .channel('layout-makeup-count')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'makeup_classes' },
        () => loadMakeupCount()
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'makeup_classes' },
        () => loadMakeupCount()
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      window.removeEventListener('makeup-changed', handleMakeupChange);
      supabase.removeChannel(channel);
    };
  }, [user, selectedBranchId]);

  // Load new trial bookings count - realtime + fallback polling
  useEffect(() => {
    if (!user) return;

    const loadTrialCount = async () => {
      try {
        const count = await getNewTrialCount(selectedBranchId);
        setNewTrialCount(count);
      } catch (error) {
        console.error('Error loading trial count:', error);
      }
    };

    loadTrialCount();

    // Fallback polling ทุก 5 นาที
    const interval = setInterval(loadTrialCount, 300000);

    // Listen for trial booking changes from other components
    const handleTrialChange = () => loadTrialCount();
    window.addEventListener('trial-booking-changed', handleTrialChange);

    // Realtime: refresh ทันทีเมื่อ trial_bookings มีการ INSERT/UPDATE
    const supabase = getClient();
    const channel = supabase
      .channel('layout-trial-count')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'trial_bookings' },
        () => loadTrialCount()
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'trial_bookings' },
        () => loadTrialCount()
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      window.removeEventListener('trial-booking-changed', handleTrialChange);
      supabase.removeChannel(channel);
    };
  }, [user, selectedBranchId]);

  // Chat unread badge — shared chat realtime feed (one channel with the chat page) + slow poll
  const chatUnreadCount = useChatUnreadTotal(!!user);

  // VEX pending practice-request count (badge on the "คำขอซ้อม" submenu).
  // Only staff who can manage VEX (super_admin/branch_admin) hit this endpoint.
  useEffect(() => {
    if (!user) return;
    if (adminUser?.role !== 'super_admin' && adminUser?.role !== 'branch_admin') return;

    const loadVexPending = async () => {
      try {
        const { authFetch } = await import('@/lib/auth-fetch');
        const res = await authFetch('/api/admin/vex/practices?status=proposed');
        if (!res.ok) return;
        const data = await res.json();
        setVexPendingCount((data.practices || []).length);
        const slips = await authFetch('/api/admin/vex/trips?count=pending');
        if (slips.ok) setTripSlipCount((await slips.json()).pending || 0);
      } catch {
        // non-fatal
      }
    };

    loadVexPending();
    const interval = setInterval(loadVexPending, 120000); // every 2 min
    const handler = () => loadVexPending();
    window.addEventListener('vex-practices-changed', handler);
    return () => {
      clearInterval(interval);
      window.removeEventListener('vex-practices-changed', handler);
    };
  }, [user, adminUser?.role]);


  // Students' 3D models waiting for a teacher: badge on "ต่อ 3D"; the builder fires 'vex-models-changed' after a review
  useEffect(() => {
    if (!user || !adminUser?.role) return;
    const load = async () => {
      try {
        const { authFetch } = await import('@/lib/auth-fetch');
        const res = await authFetch('/api/admin/vex/builds?count=pending');
        if (res.ok) setVexModelCount((await res.json()).pending || 0);
      } catch {
        // non-fatal
      }
    };
    load();
    const interval = setInterval(load, 300000); // every 5 min
    window.addEventListener('vex-models-changed', load);
    return () => {
      clearInterval(interval);
      window.removeEventListener('vex-models-changed', load);
    };
  }, [user, adminUser?.role]);

  const navCounts = useMemo(
    () => ({ trial: newTrialCount, makeup: pendingMakeupCount, chat: chatUnreadCount, followups: followupCount }),
    [newTrialCount, pendingMakeupCount, chatUnreadCount, followupCount],
  );

  // Follow-up badge — counts "ยังไม่ติดต่อ" for the selected branch; the page fires
  // 'followups-changed' after each save so the number drops right away.
  useEffect(() => {
    if (!user) return;
    if (adminUser?.role !== 'super_admin' && adminUser?.role !== 'branch_admin') return;

    const loadFollowups = async () => {
      try {
        const { authFetch } = await import('@/lib/auth-fetch');
        const qs = new URLSearchParams({ count: 'pending' });
        if (selectedBranchId) qs.set('branchId', selectedBranchId);
        const res = await authFetch(`/api/admin/followups?${qs}`);
        if (res.ok) setFollowupCount((await res.json()).pending || 0);
      } catch {
        // non-fatal
      }
    };

    loadFollowups();
    const interval = setInterval(loadFollowups, 300000); // every 5 min
    window.addEventListener('followups-changed', loadFollowups);
    return () => {
      clearInterval(interval);
      window.removeEventListener('followups-changed', loadFollowups);
    };
  }, [user, adminUser?.role, selectedBranchId]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  // Teachers land on their own home page, not the admin dashboard
  useEffect(() => {
    if (adminUser?.role === 'teacher' && pathname === '/dashboard') {
      router.replace('/teacher');
    }
  }, [adminUser, pathname, router]);

  // Installed app (home-screen icon) opens on the chat — the team lives there (owner 9 Dec 2026).
  // Only the launch: once per app session, so tapping "Dashboard" later still works.
  // (manifest start_url is /chat too, but iOS keeps the start_url it saw at install time)
  const launchHandled = useRef(false);
  useEffect(() => {
    if (launchHandled.current || !adminUser) return;
    launchHandled.current = true;
    if (sessionStorage.getItem('app-launched')) return;
    sessionStorage.setItem('app-launched', '1');
    if (adminUser.role !== 'super_admin' && adminUser.role !== 'branch_admin') return;
    if (pathname === '/dashboard' && isStandalone()) router.replace('/chat');
  }, [adminUser, pathname, router]);



  const navigation = useMemo(
    () => buildNavigation({ ...navCounts, vexRequests: vexPendingCount, tripSlips: tripSlipCount, vexModels: vexModelCount }),
    [navCounts, vexPendingCount, tripSlipCount, vexModelCount],
  );

  // สถิติการใช้งานเมนู (/reports/usage) — log 1 แถวต่อการเปิดหน้า ผ่าน /api/admin/track-view
  // (best-effort ไม่รอผล) · path เดิมซ้ำภายใน 30 วินาทีไม่นับ · uuid ใน path → [id]
  // menuHref = href ของเมนู sidebar ที่ตรงกับ path ยาวที่สุด (key จัดกลุ่มสถิติ — เปลี่ยนชื่อเมนูไม่แตกแถว), menu = ชื่อไว้แสดง
  const lastViewRef = useRef<{ path: string; at: number } | null>(null);
  useEffect(() => {
    if (!adminUser || !pathname) return;
    const path = pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[id]');
    const now = Date.now();
    if (lastViewRef.current?.path === path && now - lastViewRef.current.at < 30_000) return;
    lastViewRef.current = { path, at: now };

    let menu: string | null = null;
    let menuHref: string | null = null;
    const walk = (items: NavigationItem[]) => items.forEach((it) => {
      if (it.href && (pathname === it.href || pathname.startsWith(it.href + '/')) && it.href.length > (menuHref?.length ?? 0)) {
        menuHref = it.href;
        menu = it.name;
      }
      if (it.subItems) walk(it.subItems);
    });
    walk(navigation);

    authFetch('/api/admin/track-view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, menu, menuHref }),
      keepalive: true,
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- navigation changes with badge counts; only a navigation should log
  }, [pathname, adminUser?.id]);

  // ใช้ useMemo เพื่อ filter navigation
  const mayManageSettings = canManageSettings();
  const filteredNavigation = useMemo(
    () => (adminUser ? filterNavigation(navigation, { role: adminUser.role, canManageSettings: mayManageSettings }) : []),
    [navigation, adminUser?.role, mayManageSettings] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Phone / tablet (below lg): top-level pages show the bottom tabs, everything deeper shows a back arrow
  const mainRef = useRef<HTMLElement>(null);
  const topLevelHrefs = useMemo(() => ['/menu', ...menuHrefs(filteredNavigation)], [filteredNavigation]);
  const isTopLevel = topLevelHrefs.includes(pathname);
  const parentHref = topLevelHrefs
    .filter((h) => pathname.startsWith(h + '/'))
    .sort((x, y) => y.length - x.length)[0] ?? '/menu';
  const goBack = useAppBack(parentHref);
  const phoneTitle = filteredNavigation
    .flatMap((item) => [item, ...(item.subItems ?? [])])
    .find((item) => item.href === pathname && item.phoneTitle)?.phoneTitle;

  // Auto-expand menu items based on current path
  useEffect(() => {
    const expandedMenus = filteredNavigation
      .filter(item => 
        !item.ownSidebar && item.subItems?.some(sub => sub.href && pathname.startsWith(sub.href))
      )
      .map(item => item.name);
    setExpandedItems(expandedMenus);
  }, [pathname, filteredNavigation]);

  // Reset navigating state when pathname changes หรือ timeout
  useEffect(() => {
    setNavigating(false);
  }, [pathname]);
  
  // Safety: Reset navigating ถ้าค้างเกิน 3 วินาที
  useEffect(() => {
    if (navigating) {
      const timeout = setTimeout(() => {
        setNavigating(false);
      }, 3000);
      return () => clearTimeout(timeout);
    }
  }, [navigating]);

  const toggleExpanded = (itemName: string) => {
    setExpandedItems(prev =>
      prev.includes(itemName)
        ? prev.filter(name => name !== itemName)
        : [...prev, itemName]
    );
  };

  const handleSignOut = useCallback(async () => {
    await signOut();
    router.push('/login');
  }, [signOut, router]);
  const appMenu = useMemo(() => ({ items: filteredNavigation, signOut: handleSignOut }), [filteredNavigation, handleSignOut]);

  if (authLoading) {
    return <PageLoading />;
  }

  if (!user) {
    return null;
  }

  // auth โหลดเสร็จแล้วแต่ไม่พบข้อมูล admin user ในระบบ
  if (!adminUser) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="text-center max-w-md p-8">
          <div className="text-red-500 text-5xl mb-4">⚠</div>
          <h2 className="text-xl font-bold text-foreground mb-2">ไม่พบข้อมูลผู้ดูแลระบบ</h2>
          <p className="text-muted-foreground mb-4">
            ไม่พบข้อมูลสิทธิ์สำหรับ email: {user?.email || 'ไม่ทราบ'}
            <br />กรุณาติดต่อผู้ดูแลระบบเพื่อเพิ่มสิทธิ์การใช้งาน
          </p>
          <Button onClick={() => signOut()} variant="outline">
            ออกจากระบบ
          </Button>
        </div>
      </div>
    );
  }

  // ครูต้องเชื่อม LINE + เพิ่ม OA เป็นเพื่อน ก่อนใช้งาน — บังคับเต็มจอ.
  // รอ lineStatus.loading ให้จบก่อน ไม่งั้นจอกระพริบเป็น gate ทุกครั้งที่โหลด.
  // friend === null = เช็คไม่ได้/LINE ล่ม → ปล่อยผ่าน (บล็อกเฉพาะ false ที่ยืนยันแล้ว)
  if (
    adminUser.role === 'teacher' &&
    !lineStatus.loading &&
    lineStatus.applicable &&
    (!lineStatus.linked || lineStatus.friend === false)
  ) {
    return (
      <Suspense fallback={null}>
        <TeacherLineGate
          teacherName={adminUser.displayName}
          currentPath={pathname}
          linked={lineStatus.linked}
          onSignOut={() => signOut()}
          onRecheck={lineStatus.refresh}
        />
      </Suspense>
    );
  }

  // collect every leaf href so we can pick the MOST specific match.
  // plain const (NOT useMemo) — this runs after early returns above, so a hook here
  // would break the rules of hooks ("rendered more hooks than previous render").
  const allHrefs: string[] = [];
  const collectHrefs = (items: NavigationItem[]) => items.forEach((it) => {
    if (it.href) allHrefs.push(it.href);
    if (it.subItems) collectHrefs(it.subItems);
  });
  collectHrefs(navigation);

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === href;
    if (pathname === href) return true;
    if (!pathname.startsWith(href + '/')) return false;
    // not active if a more-specific menu item also matches (e.g. /quizzes vs /quizzes/scores)
    return !allHrefs.some((h) => h !== href && h.startsWith(href + '/') && (pathname === h || pathname.startsWith(h + '/')));
  };

  const isSubItemActive = (item: NavigationItem) => {
    return item.subItems?.some((sub) => sub.href && isActive(sub.href));
  };

  const currentSet = filteredNavigation.find((item) => item.ownSidebar && isSubItemActive(item));
  const openSet = wholeMenuAt === pathname ? undefined : currentSet;
  // in the full menu a set is one plain row that opens its first page
  const sidebarItems = openSet
    ? sidebarOfSet(openSet)
    : filteredNavigation.map((item) => (item.ownSidebar ? { ...item, href: item.subItems?.[0]?.href, subItems: undefined } : item));
  const isItemActive = (item: NavigationItem) => (item.ownSidebar ? item.name === currentSet?.name : !!item.href && isActive(item.href));

  return (
    <div className="app-shell overflow-hidden bg-background" data-tabbar={isTopLevel} data-look={phoneTitle ? 'app' : undefined}>
      <div className="flex h-full">
        {/* Loading overlay — z-[100] to cover sidebar (z-50) */}
        {navigating && <Loading fullScreen size="lg" className="z-[100]" />}
        
        {/* Sidebar — desktop only; phones use the bottom tabs + /menu */}
        <div
          className={cn(
            'hidden lg:block pt-safe bg-[#faf7f5] dark:bg-card shadow-lg transition-[width] duration-200 ease-in-out',
            sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
          )}
        >
          <div className="flex h-full flex-col">
            {/* Logo + collapse toggle (inside the sidebar, aoo pattern) */}
            <div className={cn('group/logo flex h-14 items-center justify-between border-b border-[#efe9e6] dark:border-border pl-6 pr-3', sidebarCollapsed && 'lg:justify-center lg:px-2')}>
              {/* Wordmark — hidden on desktop when collapsed (still shown in mobile drawer) */}
              <div className={cn('flex items-center', sidebarCollapsed && 'lg:hidden')}>
                <Image
                  src="/logo.svg"
                  alt="CodeLab School"
                  width={150}
                  height={40}
                  className="h-8 w-auto dark:hidden"
                  priority
                />
                <Image
                  src="/logo-white.svg"
                  alt="CodeLab School"
                  width={150}
                  height={40}
                  className="h-8 w-auto hidden dark:block"
                  priority
                />
              </div>
              {/* Collapsed (desktop): logo mark, swaps to the expand button on hover */}
              {sidebarCollapsed && (
                <Image
                  src="/logo-just-logo.svg"
                  alt="CodeLab"
                  width={32}
                  height={32}
                  className="hidden lg:block lg:group-hover/logo:hidden h-8 w-8"
                />
              )}
              {/* Desktop collapse/expand toggle */}
              <Tooltip label={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'} side="right">
                <Button
                  variant="bare"
                  size="icon"
                  onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                  className={cn(
                    'hidden lg:inline-flex w-9 text-[#a99f99] hover:text-foreground',
                    sidebarCollapsed && 'lg:hidden lg:group-hover/logo:inline-flex'
                  )}
                  aria-label={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
                >
                  {sidebarCollapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
                </Button>
              </Tooltip>
            </div>

            {/* Navigation */}
            <nav className="flex-1 overflow-y-auto px-4 py-6">
              {openSet && (
                <Tooltip label={sidebarCollapsed ? 'เมนูหลัก' : ''} side="right">
                  <Button variant="bare" onClick={() => setWholeMenuAt(pathname)} className={cn('w-full justify-start px-3 text-[#6b5f5a] hover:text-foreground dark:text-foreground/80', sidebarCollapsed && 'justify-center')}>
                    <ArrowLeft className="h-5 w-5" />
                    <span className={cn(sidebarCollapsed && 'hidden')}>เมนูหลัก</span>
                  </Button>
                </Tooltip>
              )}
              {sidebarItems.map((item) => {
                const ItemIcon = item.icon;

                return (
                  <div key={item.name} className={item.isDivider ? '' : 'mb-1'}>
                    {item.isDivider ? (
                      <div className="my-3 border-t border-[#efe9e6] dark:border-border">
                        {item.sectionLabel && (
                          <div className={cn('pt-2 px-3 text-xs font-semibold text-[#a99f99] dark:text-muted-foreground uppercase tracking-wider', sidebarCollapsed && 'lg:hidden')}>
                            {item.sectionLabel}
                          </div>
                        )}
                      </div>
                    ) : item.subItems ? (
                      <>
                        <Tooltip label={sidebarCollapsed ? item.name : ''} side="right">
                        <button
                          onClick={() => {
                            // In collapsed rail, expand the sidebar first so submenu is usable
                            if (sidebarCollapsed) setSidebarCollapsed(false);
                            toggleExpanded(item.name);
                          }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-3 py-2 text-[15px] font-medium transition-colors',
                            sidebarCollapsed && 'lg:justify-center',
                            isSubItemActive(item)
                              ? 'bg-[#fbe9e7] text-[#ef443a] font-semibold dark:bg-primary/15 dark:text-primary'
                              : 'text-[#6b5f5a] hover:bg-[#f3ede9] dark:text-foreground/80 dark:hover:bg-muted'
                          )}
                        >
                          <div className="flex items-center">
                            {ItemIcon && (
                              <ItemIcon
                                className={cn('mr-3 h-5 w-5', sidebarCollapsed && 'lg:mr-0',
                                  isSubItemActive(item) ? 'text-[#ef443a] dark:text-primary' : (item.iconColor || 'text-[#6b5f5a] dark:text-muted-foreground'))}
                              />
                            )}
                            <span className={cn(sidebarCollapsed && 'lg:hidden')}>{item.name}</span>
                          </div>
                          <span className={cn(sidebarCollapsed && 'lg:hidden')}>
                            {expandedItems.includes(item.name) ? (
                              <ChevronDown className="h-4 w-4 opacity-60" />
                            ) : (
                              <ChevronRight className="h-4 w-4 opacity-60" />
                            )}
                          </span>
                        </button>
                        </Tooltip>
                        {expandedItems.includes(item.name) && (
                          <div className={cn('mt-1 ml-6 space-y-0.5', sidebarCollapsed && 'lg:hidden')}>
                            {item.subItems.map((subItem) => {
                              const SubItemIcon = subItem.icon;

                              return subItem.href ? (
                                <MenuLink
                                  key={subItem.name}
                                  href={subItem.href}
                                  className={cn(
                                    'flex items-center rounded-lg px-3 py-1.5 text-[15px] font-medium transition-colors',
                                    isActive(subItem.href)
                                      ? 'bg-[#ef443a] text-white font-semibold'
                                      : 'text-[#8a7d77] hover:bg-[#f3ede9] dark:text-muted-foreground dark:hover:bg-muted'
                                  )}
                                  onClick={() => {
                                    // เช็คว่าถ้ากำลังอยู่ที่หน้านี้อยู่แล้ว ไม่ต้องทำอะไร
                                    if (pathname !== subItem.href) {
                                      setNavigating(true);
                                    }
                                  }}
                                >
                                  {SubItemIcon && <SubItemIcon className="mr-3 h-4 w-4 opacity-70" />}
                                  <span className="flex-1 min-w-0 truncate whitespace-nowrap">{subItem.name}</span>
                                  {subItem.badge && (
                                    <span className="ml-2 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-semibold">
                                      {subItem.badge}
                                    </span>
                                  )}
                                </MenuLink>
                              ) : null;
                            })}
                          </div>
                        )}
                      </>
                    ) : item.href ? (
                      <Tooltip label={sidebarCollapsed ? item.name : ''} side="right">
                      <span className="block">
                      <MenuLink
                        href={item.href}
                        className={cn(
                          'relative flex items-center rounded-lg px-3 py-2 text-[15px] font-medium transition-colors',
                          sidebarCollapsed && 'lg:justify-center',
                          isItemActive(item)
                            ? 'bg-[#ef443a] text-white font-semibold'
                            : 'text-[#6b5f5a] hover:bg-[#f3ede9] dark:text-foreground/80 dark:hover:bg-muted'
                        )}
                        stay={item.ownSidebar && item.name === currentSet?.name ? () => setWholeMenuAt(null) : undefined}
                        onClick={() => {
                          setNavigating(true);
                        }}
                      >
                        <div className="flex items-center justify-between w-full">
                          <div className="flex items-center">
                            {ItemIcon && (
                              <ItemIcon
                                className={cn('mr-3 h-5 w-5', sidebarCollapsed && 'lg:mr-0',
                                  isItemActive(item) ? 'text-white' : (item.iconColor || 'text-[#6b5f5a] dark:text-muted-foreground'))}
                              />
                            )}
                            <span className={cn(sidebarCollapsed && 'lg:hidden')}>{item.name}</span>
                          </div>
                          {item.badge && (
                            <span
                              className={cn('ml-auto inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 text-xs font-bold rounded-full', sidebarCollapsed && 'lg:hidden',
                                isItemActive(item) ? 'text-[#ef443a] bg-white' : 'text-white bg-[#ef443a]')}
                            >
                              {item.badge}
                            </span>
                          )}
                        </div>
                        {/* Collapsed rail: show a dot instead of the count */}
                        {item.badge && sidebarCollapsed && (
                          <span className="hidden lg:block absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#ef443a]" />
                        )}
                      </MenuLink>
                      </span>
                      </Tooltip>
                    ) : null}
                  </div>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Main content area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top bar */}
          <header className="admin-topbar bg-card border-b border-border px-4 lg:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {/* Phone: back arrow on every page that is not a tab / menu page */}
              {!isTopLevel && (
                <Button variant="bare" size="icon" onClick={goBack} className="lg:hidden w-10 -ml-2 hover:text-foreground" aria-label="ย้อนกลับ">
                  <ArrowLeft className="h-6 w-6" />
                </Button>
              )}
              {/* Branch Selector - Mobile */}
              <div className="lg:hidden min-w-0">
                {phoneTitle ? <AppHead title={phoneTitle} /> : <BranchSelector />}
              </div>

              {/* Branch Selector - Desktop */}
              <div className="hidden lg:flex items-center gap-2">
                <BranchSelector />
              </div>
            </div>

            {/* Right side */}
            <div className="flex items-center gap-1 ml-auto">
              {/* Theme + bell: frameless icons side by side (phone: theme + profile live on /menu) */}
              <div className="flex items-center">
                <div className="hidden lg:block"><ThemeToggle /></div>
                {/* Notification Bell — list + phone push (components/layout/notification-bell.tsx) */}
                {user && <NotificationBell authUserId={user.uid} chatUnread={chatUnreadCount} />}
              </div>

              {/* Phone: all pages (teachers have it as a tab) */}
              {adminUser.role !== 'teacher' && (
                <Button asChild variant="bare" size="icon" className="lg:hidden w-10 -mr-2 hover:text-foreground">
                  <Link href="/menu" aria-label="เมนูทั้งหมด"><LayoutGrid className="h-6 w-6" /></Link>
                </Button>
              )}

              {/* User Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="relative hidden h-10 w-10 rounded-full lg:inline-flex"
                  >
                    <Avatar>
                      <AvatarImage
                        src={user.photoURL || ''}
                        alt={user.displayName || ''}
                      />
                      <AvatarFallback className="bg-primary text-primary-foreground">
                        {user.displayName?.charAt(0) || 'A'}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end" forceMount>
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-medium leading-none">
                        {adminUser?.displayName || user.displayName || 'Admin'}
                      </p>
                      <p className="text-xs leading-none text-muted-foreground">
                        {user.email}
                      </p>
                      {adminUser && (
                        <Badge 
                          variant="secondary" 
                          className="mt-1 text-xs w-fit"
                        >
                          {adminUser.role === 'super_admin' ? 'Super Admin' : 
                           adminUser.role === 'branch_admin' ? 'Branch Admin' : 'Teacher'}
                        </Badge>
                      )}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  
                  <DropdownMenuItem 
                    onClick={() => {
                      router.push('/profile');
                    }}
                  >
                    <UserIcon className="mr-2 h-4 w-4 text-blue-500" />
                    <span>โปรไฟล์ของฉัน</span>
                  </DropdownMenuItem>
                  
                  <DropdownMenuItem 
                    onClick={() => {
                      router.push('/profile/change-password');
                    }}
                  >
                    <Key className="mr-2 h-4 w-4 text-amber-500" />
                    <span>เปลี่ยนรหัสผ่าน</span>
                  </DropdownMenuItem>
                  
                  <DropdownMenuSeparator />
                  
                  <DropdownMenuItem onClick={handleSignOut}>
                    <LogOut className="mr-2 h-4 w-4 text-red-500" />
                    <span>ออกจากระบบ</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* Page content */}
          <main ref={mainRef} className="admin-main overflow-y-auto overflow-x-hidden overscroll-contain">
            {/* must stay the first child of <main>: the content after it moves and pulses */}
            <PullToRefresh scrollRef={mainRef} />
            <div className="p-4 md:p-6 pb-12">
              {/* เรื่องด่วน/ต้องรู้ — บนสุดของทุกหน้า ว่างแล้วยุบเอง.
                  วางในนี้ไม่ใช่ข้าง <main> เพราะ main คิดความสูงจาก h-4rem ของ header.
                  เพิ่มประกาศใหม่ที่ components/layout/priority-section.tsx */}
              <Suspense fallback={null}>
                <PrioritySection pathname={pathname} />
              </Suspense>
              {/* route guard — lib/auth/route-access.ts (หน้าที่ role นี้เข้าไม่ได้ แม้พิมพ์ URL ตรง) */}
              {adminUser && !canAccessRoute(pathname, adminUser.role)
                ? <AccessDenied roles={routeRuleFor(pathname)?.roles} />
                : (
                  <NavCountsProvider value={navCounts}>
                    <AppMenuProvider value={appMenu}>
                      <PageSlide pathname={pathname}>{children}</PageSlide>
                    </AppMenuProvider>
                  </NavCountsProvider>
                )}
            </div>
          </main>
          {isTopLevel && <AppTabBar role={adminUser.role} counts={navCounts} />}
          {/* เปิดค้างไว้นาน (≥10 นาที) → ชวนโหลดใหม่ — realtime ตายเงียบตอนแท็บซ่อน/คอมหลับ */}
          <StalePageOverlay />
        </div>
      </div>
    </div>
  );
}

// Main Layout Component with Providers
export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <LoadingProvider>
      <BranchProvider>
        <AdminLayoutContent>
          {children}
        </AdminLayoutContent>
      </BranchProvider>
    </LoadingProvider>
  );
}