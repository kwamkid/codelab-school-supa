'use client';

// เปิดหน้าค้างไว้นานแล้วกลับมา → หน้าต่างทับจอ "หน้านี้เปิดค้างไว้นาน" + ปุ่มโหลดใหม่ (แบบเดียวกับ aoo)
//
// ทำไม: เครื่องหลับ / แท็บอยู่เบื้องหลังนาน ๆ แล้ว websocket ของ realtime ตายเงียบ ไม่มี error
// หน้าแชทเลยค้างที่ข้อความเก่าทั้งที่ผู้ปกครองทักมาแล้ว ⇒ บอกให้เห็นชัดแล้วให้คนกดเอง
// (ไม่โหลดเองเงียบ ๆ เพราะอาจมีฟอร์ม/ข้อความที่พิมพ์ค้างอยู่)
//
// จับ 2 ทาง: แท็บถูกซ่อนนานเกินเกณฑ์ · นาฬิกากระโดด (พับจอทั้งที่แท็บเปิดอยู่ — ไม่มี visibilitychange)
// หน้าไหนมี state ที่ไม่อยู่ใน URL (เช่นห้องแชทที่เปิดอยู่) → setStaleReloadUrl() บอกว่าโหลดใหม่แล้วกลับไปที่ไหน
// Mounted once in app/(admin)/layout.tsx.
//
// Owner 8 Dec 2026 ("ยุ่งยาก" on the installed phone app):
//  • stale + nothing typed on the page → reload silently (the overlay only shows when a draft would be lost)
//  • tapping a push: sw.js asks this page to open the URL ('open-url' message) instead of the page
//    waking up stale → stale = full load of the target, fresh = soft navigation. A page that can open
//    the target in place (chat room) listens for OPEN_URL_EVENT and calls preventDefault().

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { tr } from '@/lib/i18n/core'

/** ไม่ได้ดูหน้านี้นานเท่านี้ = ข้อมูลบนจออาจไม่ใช่ล่าสุดแล้ว */
const STALE_AFTER_MS = 10 * 60 * 1000;

let reloadUrlProvider: (() => string) | null = null;

/** Page registers where a reload should land (null = current URL) */
export function setStaleReloadUrl(fn: (() => string) | null): void {
  reloadUrlProvider = fn;
}

/** Fired on window (cancelable, detail = URL) before a soft navigation to a pushed URL on the same path */
export const OPEN_URL_EVENT = 'app:open-url';

/** Something typed that a reload would throw away */
export function hasDraft(): boolean {
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'textarea, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file])',
  );
  return Array.from(fields).some((f) => !f.disabled && !f.readOnly && f.value.trim() !== '');
}

function staleReloadUrl(): string {
  try {
    if (reloadUrlProvider) return reloadUrlProvider();
  } catch { /* a broken provider must not break the reload button */ }
  return window.location.href;
}

export function StalePageOverlay() {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let hiddenAt: number | null = null;
    let isStale = false;
    let decide: ReturnType<typeof setTimeout> | null = null;

    const goStale = () => {
      isStale = true;
      // wait a moment: a push tap sends 'open-url' right after the app wakes and decides instead
      if (decide) clearTimeout(decide);
      decide = setTimeout(() => {
        decide = null;
        if (!isStale) return;
        if (hasDraft()) setStale(true);
        else window.location.replace(staleReloadUrl());
      }, 800);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      if (hiddenAt !== null && Date.now() - hiddenAt >= STALE_AFTER_MS) goStale();
      hiddenAt = null;
    };

    // Chrome throttles timers in hidden tabs, so only count while visible — the hidden case is onVisibility's
    let lastTick = Date.now();
    const tick = setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === 'visible' && now - lastTick >= STALE_AFTER_MS) goStale();
      lastTick = now;
    }, 30_000);

    // push tap (public/sw.js notificationclick) → open the target here
    const onSwMessage = (e: MessageEvent) => {
      const data = e.data || {};
      if (data.type !== 'open-url' || typeof data.url !== 'string') return;
      e.ports?.[0]?.postMessage({ ok: true });
      const target = new URL(data.url, window.location.origin);
      if (target.origin !== window.location.origin) return;
      const wasStale = isStale || (hiddenAt !== null && Date.now() - hiddenAt >= STALE_AFTER_MS);
      isStale = false;
      if (decide) { clearTimeout(decide); decide = null; }
      setStale(false);
      const path = target.pathname + target.search;
      if (wasStale) { window.location.assign(path); return; }
      if (target.pathname === window.location.pathname) {
        const ev = new CustomEvent(OPEN_URL_EVENT, { detail: path, cancelable: true });
        if (!window.dispatchEvent(ev)) return; // the page opened it in place
      }
      routerRef.current.push(path);
    };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(tick);
      if (decide) clearTimeout(decide);
      document.removeEventListener('visibilitychange', onVisibility);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, []);

  if (!stale) return null;

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-gray-900/50 backdrop-blur-sm px-4 print:hidden">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="stale-page-title"
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 shadow-2xl p-6 text-center"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 dark:bg-orange-900/30">
          <RefreshCw className="h-6 w-6 text-primary" />
        </div>
        <h2 id="stale-page-title" className="text-lg font-semibold text-gray-900 dark:text-white">{tr('หน้านี้เปิดค้างไว้นาน')}</h2>
        <p className="mt-2 text-base text-gray-600 dark:text-gray-300">{tr('โหลดหน้าใหม่เพื่อดูข้อความและข้อมูลล่าสุด')}</p>
        <div className="mt-6 flex flex-col gap-2">
          <Button onClick={() => window.location.replace(staleReloadUrl())}>
            <RefreshCw className="w-4 h-4" />{' '}{tr('โหลดหน้าใหม่')}
          </Button>
          <Button variant="ghost" onClick={() => setStale(false)}>{tr('ไว้ทีหลัง')}</Button>
        </div>
      </div>
    </div>
  );
}
