'use client';

import { Sarabun } from 'next/font/google';

const sarabun = Sarabun({
  weight: ['300', '400', '500', '600', '700'],
  subsets: ['thai', 'latin'],
  display: 'swap',
  variable: '--font-chat',
});

/**
 * Chat layout: negates admin layout padding + fills the visible area under the top bar
 * (`.chat-shell` in globals.css = --app-shell-h − --topbar-h; never 100vh — taller than the
 * iPhone screen, the keyboard then pushed the whole page up).
 * Sarabun font available via var(--font-chat) for chat text only.
 */
export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`-m-4 md:-m-6 -mb-12 chat-shell overflow-hidden ${sarabun.variable}`}>
      {children}
    </div>
  );
}
