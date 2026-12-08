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

import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** ไม่ได้ดูหน้านี้นานเท่านี้ = ข้อมูลบนจออาจไม่ใช่ล่าสุดแล้ว */
const STALE_AFTER_MS = 10 * 60 * 1000;

let reloadUrlProvider: (() => string) | null = null;

/** Page registers where a reload should land (null = current URL) */
export function setStaleReloadUrl(fn: (() => string) | null): void {
  reloadUrlProvider = fn;
}

function staleReloadUrl(): string {
  try {
    if (reloadUrlProvider) return reloadUrlProvider();
  } catch { /* a broken provider must not break the reload button */ }
  return window.location.href;
}

export function StalePageOverlay() {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      if (hiddenAt !== null && Date.now() - hiddenAt >= STALE_AFTER_MS) setStale(true);
      hiddenAt = null;
    };

    // Chrome throttles timers in hidden tabs, so only count while visible — the hidden case is onVisibility's
    let lastTick = Date.now();
    const tick = setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === 'visible' && now - lastTick >= STALE_AFTER_MS) setStale(true);
      lastTick = now;
    }, 30_000);

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onVisibility);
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
        <h2 id="stale-page-title" className="text-lg font-semibold text-gray-900 dark:text-white">หน้านี้เปิดค้างไว้นาน</h2>
        <p className="mt-2 text-base text-gray-600 dark:text-gray-300">โหลดหน้าใหม่เพื่อดูข้อความและข้อมูลล่าสุด</p>
        <div className="mt-6 flex flex-col gap-2">
          <Button onClick={() => window.location.replace(staleReloadUrl())}>
            <RefreshCw className="w-4 h-4" /> โหลดหน้าใหม่
          </Button>
          <Button variant="ghost" onClick={() => setStale(false)}>ไว้ทีหลัง</Button>
        </div>
      </div>
    </div>
  );
}
