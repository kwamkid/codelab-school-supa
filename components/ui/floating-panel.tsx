'use client';

// Ported from aoo-techstack/ui/templates/floating-panel.tsx (2026-12-08). pointer-events:auto added so it
// works above a Radix modal (body gets pointer-events:none); dialog.tsx ignores clicks inside [data-floating-panel].

/* FloatingPanel — กล่องลอยกลางของทุก dropdown / เมนู / popover / ปฏิทิน
 * (aoo-techstack/ui/OVERLAYS.md) · ต้นทาง: aoocommerce
 * `components/ui/FloatingPanel.tsx` + `lib/floating.ts` (รวมไว้ไฟล์เดียว · 0 deps นอกจาก react)
 *
 *  - วาดที่ body เสมอ (portal · z-9999 เหนือโมดัล) → กล่องแม่ที่ตัดของล้น (การ์ด · ตาราง · โมดัล ·
 *    แผงข้าง) ตัดไม่ได้ · z-index ของกล่องแม่ไม่เกี่ยว
 *  - วางด้วย `useFloatingPosition`: พลิกขึ้น/ลงตามที่ว่าง · บีบเข้าขอบจอ 8px · ไม่กว้างเกินจอ ·
 *    สูงเกินที่ว่าง = เลื่อนในกล่อง · ตามตำแหน่งตอนเลื่อนหน้า/คีย์บอร์ดมือถือขึ้น (visualViewport)
 *  - `mobileSheet` = จอแคบ (< 640px) แสดงเป็นแผ่นล่างจอแทน (ปฏิทิน · รายการยาว) — พ้นคีย์บอร์ด + safe-area
 *  - ปิดเมื่อกดนอกกล่อง / Esc (ส่ง `onDismiss`) — "ข้างใน" นับตาม React tree ไม่ใช่ DOM:
 *    dropdown ที่ซ้อนอยู่ใน popover อีกชั้น (ก็วาดที่ body เหมือนกัน) กดแล้วกล่องแม่ไม่ปิดตาม
 *
 * ⛔ ห้ามส่ง top/left/maxHeight ใน `style` — hook เขียนลง DOM เอง
 * ⛔ `anchorRef` ต้องเป็น useRef / callback ref ที่คงที่ — ห้าม inline `ref={el => …}`
 *
 * <FloatingPanel open={open} anchorRef={btnRef} onDismiss={() => setOpen(false)}
 *   placement="bottom" align="end" matchWidth="min" className="rounded-lg bg-white shadow-lg">…</FloatingPanel>
 */

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';

/* ───────────────────────── positioning (aoocommerce lib/floating.ts) ───────────────────────── */

/** ชั้นของของลอยทั้งหมด — สูงกว่าโมดัล (z-50) · แถบหัว · bulk bar */
export const FLOATING_Z = 9999;
/** ระยะห่างจากขอบจอขั้นต่ำ (px) */
export const FLOATING_EDGE = 8;
/** จอแคบกว่านี้ (px) = มือถือ — ของที่เปิด `mobileSheet` จะเป็นแผ่นล่างจอ (= breakpoint `sm` ของ Tailwind) */
export const FLOATING_MOBILE_MAX = 640;

export type FloatingSide = 'bottom' | 'top';
export type FloatingAlign = 'start' | 'end' | 'center';

export interface ViewBox { top: number; left: number; right: number; bottom: number }

/** ส่วนของจอที่มองเห็นจริง (มือถือตอนคีย์บอร์ดขึ้น จอเตี้ยลงมาก — innerHeight หลอก) */
export function visibleViewport(): ViewBox {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  if (!vv) return { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };
  return { top: vv.offsetTop, left: vv.offsetLeft, right: vv.offsetLeft + vv.width, bottom: vv.offsetTop + vv.height };
}

export interface FloatingPositionInput {
  anchor: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right' | 'width'>;
  /** ขนาดตามธรรมชาติของกล่อง (ก่อนบีบ) */
  width: number;
  height: number;
  /** ด้านที่อยากได้ — ไม่พอแล้วจะพลิกเอง (default bottom) */
  placement?: FloatingSide;
  /** start = ซ้ายตรงกัน · end = ขวาตรงกัน · center = กึ่งกลาง */
  align?: FloatingAlign;
  gap?: number;
  view?: ViewBox;
}

export interface FloatingPosition {
  top: number;
  left: number;
  /** ความสูงที่ใช้ได้จริงด้านที่เลือก — ตั้งเป็น max-height ของกล่อง */
  maxHeight: number;
  maxWidth: number;
  side: FloatingSide;
}

/** ฟังก์ชันบริสุทธิ์ — เทสต์ได้ / ใช้กับที่ที่วางตำแหน่งเองก็ได้ */
export function computeFloatingPosition({
  anchor,
  width,
  height,
  placement = 'bottom',
  align = 'start',
  gap = 4,
  view = visibleViewport(),
}: FloatingPositionInput): FloatingPosition {
  const spaceBelow = Math.max(0, view.bottom - anchor.bottom - gap - FLOATING_EDGE);
  const spaceAbove = Math.max(0, anchor.top - view.top - gap - FLOATING_EDGE);
  const pref = placement === 'top' ? spaceAbove : spaceBelow;
  const other = placement === 'top' ? spaceBelow : spaceAbove;
  const otherSide: FloatingSide = placement === 'top' ? 'bottom' : 'top';

  // พอด้านที่อยากได้ → ใช้ · ไม่พอแต่อีกด้านพอ → พลิก · ไม่พอทั้งคู่ → ด้านที่กว้างกว่า (แล้วเลื่อนในกล่อง)
  let side: FloatingSide = placement;
  if (height > pref && (height <= other || other > pref)) side = otherSide;
  const avail = side === 'bottom' ? spaceBelow : spaceAbove;
  const usedH = Math.min(height, avail);
  const top = side === 'bottom' ? anchor.bottom + gap : anchor.top - gap - usedH;

  const maxWidth = Math.max(0, view.right - view.left - FLOATING_EDGE * 2);
  const w = Math.min(width, maxWidth);
  let left =
    align === 'end' ? anchor.right - w
      : align === 'center' ? anchor.left + anchor.width / 2 - w / 2
        : anchor.left;
  left = Math.min(Math.max(left, view.left + FLOATING_EDGE), view.right - FLOATING_EDGE - w);

  return { top, left, maxHeight: avail, maxWidth, side };
}

export interface UseFloatingOptions {
  open: boolean;
  placement?: FloatingSide;
  align?: FloatingAlign;
  gap?: number;
  /** `min` = กว้างอย่างน้อยเท่าปุ่ม · `exact` = เท่าปุ่มพอดี · ไม่ส่ง = ตามเนื้อหา */
  matchWidth?: 'min' | 'exact';
  /**
   * `panel` (default) = ตัวกล่องเลื่อนทั้งกล่อง · `inner` = ผู้เรียกจัดเอง (กล่อง flex-col +
   * รายการข้างใน `min-h-0 overflow-y-auto` เพื่อให้ช่องค้นหาหัวกล่องค้าง)
   */
  scroll?: 'panel' | 'inner';
  /** เพดานความกว้าง (px) — ยังไงก็ไม่เกินจอ − 16px */
  maxWidth?: number;
  /** ปิดการวางตำแหน่ง (เช่นตอนเป็นแผ่นล่างจอ) */
  disabled?: boolean;
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * วางกล่อง `position: fixed` ให้ติดปุ่ม — เขียน style ลง DOM ตรง ๆ (ไม่ใช่ state) ก่อน paint ทุก render
 * จึงไม่มีเฟรมที่กล่องแวบผิดที่ · ตามตำแหน่งเมื่อเลื่อนหน้า/กล่องใดก็ได้ · ย่อขยายจอ · คีย์บอร์ดมือถือ ·
 * เนื้อหาในกล่องเปลี่ยนขนาด
 */
export function useFloatingPosition(
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  { open, placement = 'bottom', align = 'start', gap = 4, matchWidth, scroll = 'panel', maxWidth, disabled = false }: UseFloatingOptions,
) {
  const active = open && !disabled;

  const update = () => {
    const a = anchorRef.current;
    const p = panelRef.current;
    if (!a || !p) return;
    const view = visibleViewport();
    const rect = a.getBoundingClientRect();
    const viewW = Math.max(0, view.right - view.left - FLOATING_EDGE * 2);
    const s = p.style;
    // ปลดเพดานชั่วคราวทำให้ scrollTop กลับเป็น 0 — จำไว้แล้วคืนท้ายฟังก์ชัน (บั๊กจริง: กล่องสูงเลื่อนไม่ได้)
    const keepScrollTop = p.scrollTop;
    // วัดขนาดธรรมชาติ: ปลดเพดานเดิมก่อน (ไม่งั้นกล่องที่เคยถูกบีบจะวัดได้เท่าเดิมตลอด)
    s.maxHeight = '';
    s.maxWidth = '';
    // เพดานจากคลาสของผู้เรียก (`max-h-72` · `max-w-sm`) ยังต้องมีผล — inline ทับคลาส จึงเอาค่าที่น้อยกว่า
    const cs = getComputedStyle(p);
    const px = (v: string) => (v.endsWith('px') ? parseFloat(v) : NaN);
    const cssMaxW = px(cs.maxWidth);
    const cssMaxH = px(cs.maxHeight);
    let maxW = maxWidth ? Math.min(maxWidth, viewW) : viewW;
    if (Number.isFinite(cssMaxW)) maxW = Math.min(maxW, cssMaxW);
    s.maxWidth = `${maxW}px`;
    if (matchWidth === 'exact') s.width = `${Math.min(rect.width, viewW)}px`;
    else if (matchWidth === 'min') s.minWidth = `${Math.min(rect.width, viewW)}px`;
    const pos = computeFloatingPosition({ anchor: rect, width: p.offsetWidth, height: p.offsetHeight, placement, align, gap, view });
    const maxH = Number.isFinite(cssMaxH) ? Math.min(cssMaxH, pos.maxHeight) : pos.maxHeight;
    s.top = `${pos.top}px`;
    s.left = `${pos.left}px`;
    s.maxHeight = `${maxH}px`;
    if (scroll === 'panel') s.overflowY = p.scrollHeight > maxH + 1 ? 'auto' : '';
    if (keepScrollTop) p.scrollTop = keepScrollTop;
    p.dataset.side = pos.side;
  };

  // ทุก render ระหว่างเปิด — เนื้อหา/ปุ่มอาจขยับโดยไม่มี event ให้ฟัง
  useIsoLayoutEffect(() => {
    if (active) update();
  });

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; update(); });
    };
    window.addEventListener('resize', schedule);
    // capture = ได้ยินการเลื่อนของทุกกล่องในหน้า (scroll ไม่ bubble) · เลื่อน "ในกล่องเอง" ไม่ต้องคำนวณใหม่
    const onScroll = (e: Event) => {
      const p = panelRef.current;
      if (p && e.target instanceof Node && p.contains(e.target)) return;
      schedule();
    };
    window.addEventListener('scroll', onScroll, true);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', schedule);
    vv?.addEventListener('scroll', schedule);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (panelRef.current) ro?.observe(panelRef.current);
    if (anchorRef.current) ro?.observe(anchorRef.current);
    return () => {
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', onScroll, true);
      vv?.removeEventListener('resize', schedule);
      vv?.removeEventListener('scroll', schedule);
      ro?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, placement, align, gap, matchWidth, scroll, maxWidth]);
}

/* ───────────────────────── viewport helpers ───────────────────────── */

const MOBILE_QUERY = `(max-width: ${FLOATING_MOBILE_MAX - 0.02}px)`;

function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** จอแคบระดับมือถือไหม (ตาม `FLOATING_MOBILE_MAX`) — SSR = false */
export function useIsMobileViewport(): boolean {
  return useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE_QUERY).matches, () => false);
}

/** ระยะที่คีย์บอร์ดมือถือบังขอบล่าง (px) — แผ่นล่างจอต้องยกขึ้นพ้น */
function subscribeViewport(cb: () => void) {
  const vv = window.visualViewport;
  vv?.addEventListener('resize', cb);
  vv?.addEventListener('scroll', cb);
  return () => {
    vv?.removeEventListener('resize', cb);
    vv?.removeEventListener('scroll', cb);
  };
}
function keyboardInset(): number {
  const vv = window.visualViewport;
  return vv ? Math.max(0, Math.round(window.innerHeight - vv.offsetTop - vv.height)) : 0;
}
function useKeyboardInset(active: boolean): number {
  const inset = useSyncExternalStore(subscribeViewport, keyboardInset, () => 0);
  return active ? inset : 0;
}

/* ───────────────────────── component ───────────────────────── */

export interface FloatingPanelProps {
  open: boolean;
  /** ปุ่ม/ช่องที่กล่องยึด — กดที่นี่ไม่นับเป็น "กดนอกกล่อง" (ผู้เรียก toggle เอง) */
  anchorRef: RefObject<HTMLElement | null>;
  /** ปิดเมื่อกดนอกกล่อง / Esc — ไม่ส่ง = ผู้เรียกจัดการเอง */
  onDismiss?: () => void;
  placement?: FloatingSide;
  align?: FloatingAlign;
  gap?: number;
  matchWidth?: UseFloatingOptions['matchWidth'];
  scroll?: UseFloatingOptions['scroll'];
  /** เพดานความกว้าง (px) — ยังไงก็ไม่เกินจอ − 16px */
  maxWidth?: number;
  /** จอแคบแสดงเป็นแผ่นล่างจอ (มีฉากหลัง · กว้างเต็มจอ · สูงไม่เกิน 85% ของจอที่เห็น) */
  mobileSheet?: boolean;
  /** ปิดแล้วไม่ถอด DOM (display:none) — กล่องเนื้อหาหนักที่เปิดบ่อย */
  keepMounted?: boolean;
  /**
   * ตัวแปร CSS ที่ต้องพกจากปุ่มไปด้วย (`--brand` · `--sf-primary` …) — กล่องย้ายไปอยู่ที่ body
   * จึงหลุดจากตัวแปรธีมของกล่องแม่ · อ่านจากปุ่มที่ยึดแล้วเขียนลงกล่อง
   */
  inheritVars?: readonly string[];
  panelRef?: RefObject<HTMLDivElement | null>;
  className?: string;
  /** สีพื้นของแผ่นล่างจอ (มือถือ) — default ขาว / slate-800 (dark) */
  sheetClassName?: string;
  /** ห้ามส่ง top/left/maxHeight — ตัวกลางเขียนเอง */
  style?: CSSProperties;
  /** กดในกล่องไม่ทะลุไปหา parent ใน React tree (แถวตารางที่กดแล้วเปิดหน้า) — default true */
  stopPropagation?: boolean;
  role?: string;
  id?: string;
  ariaLabel?: string;
  children: ReactNode;
}

export default function FloatingPanel({
  open,
  anchorRef,
  onDismiss,
  placement = 'bottom',
  align = 'start',
  gap = 4,
  matchWidth,
  scroll = 'panel',
  maxWidth,
  inheritVars,
  mobileSheet = false,
  keepMounted = false,
  panelRef: externalRef,
  className = '',
  sheetClassName = 'bg-white dark:bg-slate-800',
  style,
  stopPropagation = true,
  role,
  id,
  ariaLabel,
  children,
}: FloatingPanelProps) {
  const ownRef = useRef<HTMLDivElement>(null);
  const panelRef = externalRef ?? ownRef;
  const isMobile = useIsMobileViewport();
  const sheet = mobileSheet && isMobile;
  const kbInset = useKeyboardInset(open && sheet);

  // ต้องมาก่อนวางตำแหน่ง — ฟอนต์/ตัวแปรขนาดของธีมเปลี่ยนขนาดกล่องที่วัดได้
  useIsoLayoutEffect(() => {
    if (!open || !inheritVars?.length) return;
    const copy = () => {
      const a = anchorRef.current;
      const p = panelRef.current;
      if (!a || !p) return false;
      const cs = getComputedStyle(a);
      for (const name of inheritVars) {
        const v = cs.getPropertyValue(name);
        if (v) p.style.setProperty(name, v);
      }
      return true;
    };
    if (copy()) return;
    // anchor ยังไม่ผูก (callback ref ของแม่ผูกหลัง layout effect ของลูก) — ลองใหม่เฟรมถัดไป
    const raf = requestAnimationFrame(() => { copy(); });
    return () => cancelAnimationFrame(raf);
  });

  useFloatingPosition(anchorRef, panelRef, { open, placement, align, gap, matchWidth, scroll, maxWidth, disabled: sheet });

  // "กดข้างใน" ตาม React tree: React จัดการ pointerdown ที่ root ก่อน event bubble ถึง window
  // → กล่องลูกที่ portal ออกไปอีกชั้นก็ยังนับเป็นข้างในของกล่องนี้
  const insideRef = useRef(false);
  const onDismissRef = useRef(onDismiss);
  useEffect(() => { onDismissRef.current = onDismiss; }, [onDismiss]);
  const dismissible = Boolean(onDismiss);

  useEffect(() => {
    if (!open || !dismissible) return;
    const reset = () => { insideRef.current = false; };
    const onDown = (e: PointerEvent) => {
      if (insideRef.current) { insideRef.current = false; return; }
      const t = e.target as Node | null;
      if (t && anchorRef.current?.contains(t)) return;
      if (t && panelRef.current?.contains(t)) return;
      // แผ่นล่างจอ: ฉากหลังปิดด้วย click (กันแตะทะลุไปโดนของข้างใต้หลังกล่องหาย)
      if (t instanceof Element && t.closest('[data-floating-backdrop]')) return;
      onDismissRef.current?.();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismissRef.current?.();
    };
    window.addEventListener('pointerdown', reset, true);
    window.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', reset, true);
      window.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, dismissible, anchorRef, panelRef]);

  if (typeof document === 'undefined' || (!open && !keepMounted)) return null;
  const hiddenStyle: CSSProperties | undefined = open ? undefined : { display: 'none' };

  const markInside = () => { insideRef.current = true; };
  const stop = stopPropagation ? (e: React.SyntheticEvent) => e.stopPropagation() : undefined;

  if (sheet) {
    return createPortal(
      <>
        {open && (
          <div
            data-floating-backdrop=""
            className="fixed inset-0 bg-black/30"
            style={{ zIndex: FLOATING_Z, pointerEvents: 'auto' }}
            onPointerDown={markInside}
            onClick={e => { e.stopPropagation(); onDismissRef.current?.(); }}
          />
        )}
        <div
          ref={panelRef}
          data-floating-panel="sheet"
          role={role}
          id={id}
          aria-label={ariaLabel}
          onPointerDown={markInside}
          onClick={stop}
          className={`fixed inset-x-0 overflow-y-auto overscroll-contain rounded-t-2xl shadow-2xl ${sheetClassName} ${className}`}
          style={{
            ...style,
            // แผ่นล่างจอกว้างเต็มจอเสมอ — ทับความกว้าง/ตำแหน่งของโหมดยึดปุ่ม (ทั้งจาก style และที่ hook เคยเขียน)
            width: 'auto',
            minWidth: 0,
            maxWidth: 'none',
            top: 'auto',
            left: 0,
            right: 0,
            // แผ่นล่างจอมุมบนมนเท่านั้น — className ของโหมดลอย (rounded-xl · border) ห้ามทับ
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
            zIndex: FLOATING_Z,
            pointerEvents: 'auto',
            bottom: kbInset,
            maxHeight: `calc(${kbInset ? `${window.visualViewport?.height ?? window.innerHeight}px` : '100dvh'} * 0.85)`,
            paddingBottom: kbInset ? undefined : 'env(safe-area-inset-bottom)',
            ...hiddenStyle,
          }}
        >
          <div className="flex justify-center pb-1 pt-2" aria-hidden>
            <span className="h-1 w-10 rounded-full bg-gray-300 dark:bg-slate-600" />
          </div>
          {children}
        </div>
      </>,
      document.body,
    );
  }

  return createPortal(
    <div
      ref={panelRef}
      data-floating-panel=""
      role={role}
      id={id}
      aria-label={ariaLabel}
      onPointerDown={markInside}
      onClick={stop}
      className={`fixed ${className}`}
      style={{ ...style, zIndex: FLOATING_Z, pointerEvents: 'auto', ...hiddenStyle }}
    >
      {children}
    </div>,
    document.body,
  );
}
