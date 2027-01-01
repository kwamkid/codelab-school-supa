// components/layout/app-menu.ts
// The ONE menu of the admin app: desktop sidebar, phone tab bar and the /menu page all read it
// (same items, same permissions, same badge numbers). New page = one entry here.
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Building,
  Calendar,
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  ClipboardCheck,
  Crown,
  FileMinus,
  FileSignature,
  FileText,
  FileWarning,
  GraduationCap,
  Headset,
  Home,
  Landmark,
  Layers,
  Lightbulb,
  Megaphone,
  MessageCircle,
  PhoneCall,
  Plane,
  Play,
  HandCoins,
  Receipt,
  Repeat,
  School,
  Send,
  Settings,
  Target,
  TestTube,
  Trophy,
  Undo2,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
  Blocks,
  Shapes,
} from 'lucide-react'
import type { StaffRole } from '@/lib/auth/route-access'
import type { NavCounts } from '@/contexts/NavCountsContext'
import { VEX_BUILDER_STAFF_URL } from '@/lib/vex/builder-link'

export interface NavigationItem {
  name: string;
  /** phone app shell: the page is in the app look — this title + logo replace the plain top bar */
  phoneTitle?: string;
  /** page of this app, or https://… of another one (opens in a new tab) */
  href?: string;
  icon?: LucideIcon;
  iconColor?: string;
  badge?: number;
  subItems?: NavigationItem[];
  requiredRole?: StaffRole[];
  requiredPermission?: 'canManageSettings';
  /** opens as its own sidebar (the whole menu is swapped while on one of its pages) */
  ownSidebar?: boolean;
  /** inside an ownSidebar set: title above this group of pages */
  section?: string;
  isDivider?: boolean;
  sectionLabel?: string;
  /** divider only: group title on the /menu page (sidebar shows just the line) */
  groupLabel?: string;
}

export interface MenuCounts extends NavCounts {
  vexRequests: number
  tripSlips: number
}

export function buildNavigation(counts: MenuCounts): NavigationItem[] {
  return [
    // Teacher home — today's classes for the logged-in teacher
    {
      name: 'หน้าหลัก',
      phoneTitle: 'วันนี้',
      href: '/teacher',
      icon: Home,
      iconColor: 'text-orange-500',
      requiredRole: ['teacher']
    },
    {
      name: 'Dashboard',
      phoneTitle: 'วันนี้',
      href: '/dashboard',
      icon: Home,
      iconColor: 'text-blue-500',
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'divider-1',
      isDivider: true,
      groupLabel: 'งานเรียน'
    },
    // --- งานเรียน: ทดลอง / ลงทะเบียน / ลาและชดเชย ---
    {
      name: 'ทดลองเรียน',
      phoneTitle: 'ทดลองเรียน',
      href: '/trial',
      icon: TestTube,
      iconColor: 'text-cyan-600',
      badge: counts.trial || undefined,
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'ลงทะเบียนเรียน',
      phoneTitle: 'ลงทะเบียนเรียน',
      href: '/enrollments',
      icon: Calendar,
      iconColor: 'text-green-600',
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'ลาและชดเชย',
      phoneTitle: 'ลาและชดเชย',
      href: '/makeup',
      icon: Repeat,
      iconColor: 'text-yellow-600',
      badge: counts.makeup || undefined,
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'divider-1b',
      isDivider: true,
      groupLabel: 'ลูกค้า'
    },
    // --- ลูกค้า: แชท / ติดตาม / รายชื่อ ---
    {
      name: 'แชท',
      phoneTitle: 'แชท',
      href: '/chat',
      icon: MessageCircle,
      iconColor: 'text-purple-500',
      badge: counts.chat || undefined,
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'ติดตามลูกค้า',
      phoneTitle: 'โทรตาม',
      href: '/followups',
      icon: PhoneCall,
      iconColor: 'text-rose-500',
      badge: counts.followups || undefined,
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'ลูกค้า',
      icon: Users,
      iconColor: 'text-blue-600',
      subItems: [
        {
          name: 'ผู้ปกครอง',
          phoneTitle: 'ผู้ปกครอง',
          href: '/parents',
          icon: Users,
          iconColor: 'text-sky-500',
          requiredRole: ['super_admin', 'branch_admin']
        },
        {
          name: 'นักเรียน',
          phoneTitle: 'นักเรียน',
          href: '/students',
          icon: UserCheck,
          iconColor: 'text-purple-600',
          requiredRole: ['super_admin', 'branch_admin']
        },
      ]
    },
    {
      name: 'divider-2',
      isDivider: true,
      groupLabel: 'ข้อมูลโรงเรียน'
    },
    // --- ข้อมูลพื้นฐาน & จัดการ ---
    {
      name: 'คลาสเรียน',
      phoneTitle: 'คลาสเรียน',
      href: '/classes',
      icon: GraduationCap,
      iconColor: 'text-orange-600',
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'ผู้ช่วยจัดตาราง',
      phoneTitle: 'จัดตาราง',
      href: '/classes/assistant',
      icon: CalendarDays,
      iconColor: 'text-violet-500',
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'ข้อมูลพื้นฐาน',
      icon: Building,
      iconColor: 'text-cyan-500',
      subItems: [
        {
          name: 'ห้องเรียน',
          href: '/rooms',
          icon: School,
          iconColor: 'text-indigo-500',
          requiredRole: ['super_admin', 'branch_admin']
        },
        {
          name: 'วันหยุด',
          href: '/holidays',
          icon: CalendarDays,
          iconColor: 'text-pink-500',
          requiredRole: ['super_admin', 'branch_admin']
        },
        {
          name: 'วิชา',
          href: '/subjects',
          icon: BookOpen,
          iconColor: 'text-green-500',
          requiredRole: ['super_admin', 'branch_admin']
        },
      ]
    },
    // Super admin: single unified page (admins + teachers + invites)
    {
      name: 'ผู้ใช้งาน และครู',
      href: '/users',
      icon: Users,
      iconColor: 'text-orange-500',
      requiredRole: ['super_admin']
    },
    // Branch admin: teacher profile management only (cannot access /users)
    {
      name: 'ครูผู้สอน',
      href: '/teachers',
      icon: UserCog,
      iconColor: 'text-purple-500',
      requiredRole: ['branch_admin']
    },
    {
      name: 'กิจกรรม',
      href: '/events',
      icon: CalendarDays,
      iconColor: 'text-pink-600',
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'divider-3',
      isDivider: true,
      sectionLabel: 'สำหรับครู'
    },
    // --- สำหรับครู ---
    {
      name: 'การสอน',
      icon: GraduationCap,
      iconColor: 'text-amber-500',
      requiredRole: ['super_admin', 'teacher'],
      subItems: [
        {
          name: 'สื่อการสอน',
          href: '/teaching-materials',
          icon: Layers,
          iconColor: 'text-violet-500',
          requiredRole: ['super_admin']
        },
        {
          name: 'Slides & เนื้อหา',
          href: '/teaching/slides',
          icon: Play,
          iconColor: 'text-rose-500',
          requiredRole: ['super_admin', 'teacher']
        },
      ]
    },
    {
      name: 'เช็คชื่อ',
      phoneTitle: 'เช็คชื่อ',
      href: '/attendance',
      icon: UserCheck,
      iconColor: 'text-emerald-500',
      requiredRole: ['super_admin', 'branch_admin']
    },
    {
      name: 'Quiz',
      href: '/quizzes',
      icon: FileText,
      iconColor: 'text-sky-500',
      requiredRole: ['super_admin', 'teacher']
    },
    {
      name: 'คะแนนนักเรียน',
      href: '/quizzes/scores',
      icon: BarChart3,
      iconColor: 'text-indigo-500',
      requiredRole: ['super_admin', 'teacher']
    },
    {
      name: 'divider-4',
      isDivider: true,
      groupLabel: 'อื่น ๆ'
    },
    // แบรนด์บุ๊ก สำหรับแอดมินสาขา/ครู (super_admin เห็นในกลุ่มผู้บริหาร)
    {
      name: 'แบรนด์บุ๊ก',
      href: '/marketing/brand-book',
      icon: BookOpen,
      iconColor: 'text-red-500',
      requiredRole: ['branch_admin', 'teacher']
    },
    // --- ผู้บริหาร (super_admin) / รายงาน & ตั้งค่า ---
    {
      name: 'ผู้บริหาร',
      icon: Crown,
      iconColor: 'text-amber-500',
      requiredRole: ['super_admin'],
      subItems: [
        {
          name: 'รายงานผู้บริหาร',
          phoneTitle: 'ผู้บริหาร',
          href: '/reports/business',
          icon: BarChart3,
          iconColor: 'text-indigo-600'
        },
        {
          name: 'หน้าครู',
          phoneTitle: 'หน้าครู',
          href: '/teacher',
          icon: GraduationCap,
          iconColor: 'text-orange-500'
        },
        {
          name: 'กรวยขายจากแชท',
          phoneTitle: 'กรวยแชท',
          href: '/reports/chat-funnel',
          icon: Target,
          iconColor: 'text-pink-600'
        },
        {
          name: 'Customer Insight',
          href: '/marketing/insights',
          icon: Lightbulb,
          iconColor: 'text-amber-500'
        },
        {
          name: 'แผนการตลาด',
          href: '/marketing/plans',
          icon: Megaphone,
          iconColor: 'text-orange-500'
        },
        {
          name: 'ปฏิทินคอนเทนต์',
          href: '/marketing/calendar',
          icon: CalendarHeart,
          iconColor: 'text-pink-500'
        },
        {
          name: 'แบรนด์บุ๊ก',
          href: '/marketing/brand-book',
          icon: BookOpen,
          iconColor: 'text-red-500'
        },
        {
          name: 'ประสิทธิภาพแอดมินแชท',
          phoneTitle: 'แอดมินแชท',
          href: '/reports/chat-admins',
          icon: Headset,
          iconColor: 'text-sky-600'
        },
        {
          name: 'Export แชทให้ AI',
          phoneTitle: 'Export แชท',
          href: '/reports/chat-export',
          icon: Bot,
          iconColor: 'text-violet-600'
        },
        {
          name: 'ยอดที่ยังไม่ได้ลง',
          phoneTitle: 'ยอดไม่ได้ลง',
          href: '/reports/payment-gaps',
          icon: FileWarning,
          iconColor: 'text-orange-500'
        },
        {
          name: 'สถิติการใช้งาน',
          phoneTitle: 'สถิติใช้งาน',
          href: '/reports/usage',
          icon: Activity,
          iconColor: 'text-teal-600'
        },
      ]
    },
    {
      name: 'รายงาน',
      icon: BarChart3,
      iconColor: 'text-indigo-600',
      requiredRole: ['super_admin', 'branch_admin'],
      subItems: [
        {
          name: 'ทดลองเรียน',
          phoneTitle: 'สถิติทดลอง',
          href: '/reports/trial',
          icon: TestTube,
          iconColor: 'text-cyan-600'
        },
        {
          name: 'สมัครเรียน',
          phoneTitle: 'ยอดสมัคร',
          href: '/reports/enrollment',
          icon: UserCheck,
          iconColor: 'text-green-600'
        },
        {
          name: 'ตารางสอน',
          phoneTitle: 'ตารางสอน',
          href: '/reports/schedule',
          icon: CalendarDays,
          iconColor: 'text-orange-600'
        },
        {
          name: 'ห้องและครูว่าง',
          phoneTitle: 'ห้อง/ครูว่าง',
          href: '/reports/availability',
          icon: Calendar,
          iconColor: 'text-teal-600'
        },
        {
          name: 'นักเรียน',
          phoneTitle: 'สถิตินักเรียน',
          href: '/reports/students',
          icon: Users,
          iconColor: 'text-blue-600'
        },
        {
          name: 'ประเมินครู',
          phoneTitle: 'ประเมินครู',
          href: '/reports/teacher-monthly',
          icon: ClipboardCheck,
          iconColor: 'text-indigo-600'
        },
        {
          name: 'VEX Team',
          phoneTitle: 'VEX Team',
          href: '/reports/vex-team',
          icon: Trophy,
          iconColor: 'text-amber-500'
        },
        {
          name: 'Notification Logs',
          phoneTitle: 'Noti Logs',
          href: '/reports/notification-logs',
          icon: Bell,
          iconColor: 'text-purple-600'
        },
        {
          name: 'ใบประกาศนียบัตร',
          href: '/certificates',
          icon: Award,
          iconColor: 'text-orange-500'
        },
      ]
    },
    {
      name: 'บัญชี',
      icon: Landmark,
      iconColor: 'text-emerald-600',
      requiredRole: ['super_admin', 'branch_admin'],
      ownSidebar: true,
      subItems: [
        { name: 'บิลและรับเงิน', href: '/billing', icon: HandCoins, iconColor: 'text-emerald-500', section: 'ขายและเก็บเงิน' },
        { name: 'ใบเสนอราคา', href: '/billing/quotations', icon: FileSignature, iconColor: 'text-indigo-500', section: 'ขายและเก็บเงิน' },
        { name: 'ใบกำกับภาษี', href: '/billing/documents/tax-invoice', icon: FileText, iconColor: 'text-blue-500', section: 'เอกสารรับเงิน' },
        { name: 'ใบเสร็จรับเงิน', href: '/billing/documents/receipt', icon: Receipt, iconColor: 'text-green-500', section: 'เอกสารรับเงิน' },
        { name: 'ใบมัดจำ', href: '/billing/documents/deposit', icon: Wallet, iconColor: 'text-amber-500', section: 'เอกสารรับเงิน' },
        { name: 'ใบลดหนี้', href: '/billing/documents/credit-note', icon: FileMinus, iconColor: 'text-red-500', section: 'เอกสารรับเงิน' },
        { name: 'ใบบันทึกคืนเงิน', href: '/billing/documents/refund-note', icon: Undo2, iconColor: 'text-orange-500', section: 'เอกสารรับเงิน' },
        { name: 'โอนเงินต่างประเทศ', href: '/billing/payouts', icon: Send, iconColor: 'text-sky-500', section: 'เงินออก' },
        { name: 'บริษัทที่ออกเอกสาร', href: '/settings/invoice-company', icon: Building, iconColor: 'text-gray-500', section: 'ตั้งค่าบัญชี', requiredPermission: 'canManageSettings' },
      ]
    },
    {
      name: 'ตั้งค่า',
      icon: Settings,
      iconColor: 'text-gray-600',
      requiredPermission: 'canManageSettings',
      subItems: [
        { name: 'สาขา', href: '/settings/branches' },
        { name: 'ทั่วไป', href: '/settings/general' },
        { name: 'ลาและชดเชย', href: '/settings/makeup' },
        { name: 'การชำระเงิน', href: '/settings/payment' },
        { name: 'เชื่อมแชท', href: '/settings/chat' },
        { name: 'Facebook Ads', href: '/settings/facebook' },
        { name: 'จัดการโรงเรียน', href: '/settings/schools' },
        { name: 'Backup', href: '/settings/backup' },
        // Data Cleaning — hidden (dev/testing tool, no longer used). Route still exists at /data-cleaning.
        // { name: 'Data Cleaning', href: '/data-cleaning' },
      ]
    },
    // --- VEX Team (bottom-most, below settings) ---
    // ครูดูตารางซ้อม/การแข่งขันได้ (view-only) — จัดการทีม/อนุมัติคำขอ เป็นของแอดมิน
    {
      name: 'VEX Team',
      icon: Trophy,
      iconColor: 'text-red-600',
      requiredRole: ['super_admin', 'branch_admin', 'teacher'],
      subItems: [
        {
          name: 'ทีม',
          href: '/vexteam',
          icon: Users,
          iconColor: 'text-red-500',
          // ครูเข้าดูได้แบบ view-only (รายชื่อทีม + Engineering Notebook);
          // ปุ่มสร้าง/แก้/ลบ/ลิงก์ทีม ถูกซ่อนในหน้าเอง
          requiredRole: ['super_admin', 'branch_admin', 'teacher']
        },
        {
          name: 'การแข่งขัน',
          href: '/vexteam/events',
          icon: CalendarDays,
          iconColor: 'text-red-500',
          requiredRole: ['super_admin', 'branch_admin', 'teacher']
        },
        {
          name: 'ตารางซ้อม',
          href: '/vexteam/practices',
          icon: CalendarClock,
          iconColor: 'text-red-500',
          requiredRole: ['super_admin', 'branch_admin', 'teacher']
        },
        {
          name: 'คำขอซ้อม',
          href: '/vexteam/practices/requests',
          icon: CalendarClock,
          iconColor: 'text-red-500',
          badge: counts.vexRequests || undefined,
          requiredRole: ['super_admin', 'branch_admin']
        },
        {
          // ฟอร์มทริปแข่งต่างประเทศ (โรงแรม/รถ/อาหาร/พาสปอร์ต/แจ้งโอน) — badge = สลิปรอตรวจ
          name: 'ทริปต่างประเทศ',
          href: '/vexteam/trips',
          icon: Plane,
          iconColor: 'text-red-500',
          badge: counts.tripSlips || undefined,
          requiredRole: ['super_admin', 'branch_admin']
        },
        {
          name: 'คลังชิ้นส่วน',
          href: '/vexteam/parts',
          icon: Shapes,
          iconColor: 'text-red-500',
          requiredRole: ['super_admin', 'branch_admin', 'teacher']
        },
        {
          // who signed in there and their rights; its button opens the builder
          name: 'VEX Builder',
          href: '/vexteam/builder-users',
          icon: Blocks,
          iconColor: 'text-red-500',
          requiredRole: ['super_admin']
        },
        {
          name: 'VEX Builder',
          href: VEX_BUILDER_STAFF_URL,
          icon: Blocks,
          iconColor: 'text-red-500',
          requiredRole: ['branch_admin', 'teacher']
        },
      ]
    },
  ];
}

/** Drops what this person may not open, then dividers left with nothing around them. */
export function filterNavigation(
  items: NavigationItem[],
  who: { role: StaffRole; canManageSettings: boolean },
): NavigationItem[] {
  const allowed: NavigationItem[] = [];
  for (const item of items) {
    if (item.requiredRole && !item.requiredRole.includes(who.role)) continue;
    if (item.requiredPermission === 'canManageSettings' && who.role !== 'super_admin' && !who.canManageSettings) continue;
    if (item.subItems) {
      const subItems = filterNavigation(item.subItems, who);
      if (subItems.length) allowed.push({ ...item, subItems });
      continue;
    }
    // no divider first, or right after another divider
    if (item.isDivider && (!allowed.length || allowed[allowed.length - 1].isDivider)) continue;
    allowed.push(item);
  }
  while (allowed.length && allowed[allowed.length - 1].isDivider) allowed.pop();
  return allowed;
}

/** Another app, not a page of this one */
export const isOutside = (href: string) => /^https?:/.test(href);

/** Every page the menu links to (= top-level pages of the app) */
export function menuHrefs(items: NavigationItem[]): string[] {
  return items.flatMap((it) => [...(it.href ? [it.href] : []), ...(it.subItems ? menuHrefs(it.subItems) : [])]);
}

export interface MenuGroup {
  label: string;
  tiles: (NavigationItem & { href: string })[];
}

/** Sidebar order → titled groups for the /menu page. A folder is its own group; a page listed twice shows once. */
export function groupMenu(items: NavigationItem[]): MenuGroup[] {
  const groups = new Map<string, MenuGroup['tiles']>();
  const seen = new Set<string>();
  const add = (label: string, item: NavigationItem, folder?: NavigationItem) => {
    if (!item.href || seen.has(item.href)) return;
    seen.add(item.href);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push({
      ...item,
      href: item.href,
      icon: item.icon ?? folder?.icon,
      iconColor: item.iconColor ?? folder?.iconColor,
    });
  };
  let label = 'งานเรียน'; // the home page sits with the first group
  for (const item of items) {
    if (item.isDivider) label = item.groupLabel ?? item.sectionLabel ?? label;
    else if (item.subItems) item.subItems.forEach((sub) => add(item.name, sub, item));
    else add(label, item);
  }
  return Array.from(groups, ([name, tiles]) => ({ label: name, tiles }));
}

/** Desktop sidebar while inside a set: its pages, a line with a title before each group. */
export function sidebarOfSet(set: NavigationItem): NavigationItem[] {
  const out: NavigationItem[] = [];
  let section: string | undefined;
  for (const item of set.subItems ?? []) {
    if (item.section !== section) {
      section = item.section;
      out.push({ name: `section:${section}`, isDivider: true, sectionLabel: section });
    }
    out.push(item);
  }
  return out;
}
