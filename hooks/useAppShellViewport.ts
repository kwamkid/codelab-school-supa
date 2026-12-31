'use client'

// hooks/useAppShellViewport.ts — app frame = the area the user really sees (port of aoocommerce AppShell).
// iOS: 100vh/100dvh ≠ visible area, and the keyboard does not shrink the layout viewport, so the chat
// composer sank under the keyboard and iOS scrolled the whole document up (header gone — owner 9 Dec 2026).
// Fix: set --app-shell-h = visualViewport.height (used by .app-shell / .chat-shell in globals.css),
// keep the document pinned at 0, and tag <html class="keyboard-open"> so CSS drops the bottom safe area.
import { useEffect } from 'react'

// `pinned: false` (parent app): the document itself scrolls there, so only the size + classes are kept in step.
// Dialogs = bottom sheets while <html> has `app-sheets`: phones only, or `sheets: 'always'` (parent app: phone frame on every screen).
export function useAppShellViewport({ pinned = true, sheets = 'phone' }: { pinned?: boolean; sheets?: 'phone' | 'always' } = {}) {
  useEffect(() => {
    const phone = window.matchMedia('(max-width: 767px)')
    const set = () => document.documentElement.classList.toggle('app-sheets', sheets === 'always' || phone.matches)
    set()
    phone.addEventListener('change', set)
    return () => { phone.removeEventListener('change', set); document.documentElement.classList.remove('app-sheets') }
  }, [sheets])
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    // tallest height seen = screen without keyboard (iOS standalone shrinks innerHeight with the keyboard too)
    let maxH = 0
    let lastW = window.innerWidth
    const apply = () => {
      if (vv.scale > 1.01) return // pinch zoom is not the keyboard
      if (window.innerWidth !== lastW) { lastW = window.innerWidth; maxH = 0 } // rotate / resize / browser zoom
      if (vv.height > 0) root.style.setProperty('--app-shell-h', `${Math.round(vv.height + (pinned ? 0 : vv.offsetTop))}px`)
      maxH = Math.max(maxH, vv.height, window.innerHeight)
      root.classList.toggle('keyboard-open', maxH - vv.height > 100)
      if (!pinned) return
      if (window.scrollY > 0 || vv.offsetTop > 0) window.scrollTo(0, 0)
    }
    apply()
    const later = () => setTimeout(apply, 50)
    const onOrientation = () => { maxH = 0; later() }
    vv.addEventListener('resize', apply)
    vv.addEventListener('scroll', apply)
    window.addEventListener('focus', apply)
    window.addEventListener('orientationchange', onOrientation)
    document.addEventListener('focusout', later)
    document.addEventListener('visibilitychange', apply)
    return () => {
      vv.removeEventListener('resize', apply)
      vv.removeEventListener('scroll', apply)
      window.removeEventListener('focus', apply)
      window.removeEventListener('orientationchange', onOrientation)
      document.removeEventListener('focusout', later)
      document.removeEventListener('visibilitychange', apply)
      root.style.removeProperty('--app-shell-h')
      root.classList.remove('keyboard-open')
    }
  }, [pinned])
}
