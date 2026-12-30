"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { XIcon } from "lucide-react"

import { cn } from "@/lib/utils"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => {
  return (
    <DialogPrimitive.Overlay
      ref={ref}
      data-slot="dialog-overlay"
      className={cn(
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50",
        className
      )}
      {...props}
    />
  )
})
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

/** Clicks inside a FloatingPanel (date picker etc., portaled to body) are not "outside" the dialog. */
function isFloatingTarget(e: Event) {
  const t = e.target as Element | null
  return !!t?.closest?.('[data-floating-panel],[data-floating-backdrop]')
}

const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([type=hidden]):not([type=range]), textarea, [contenteditable="true"]'

/**
 * Touch screens: no field inside an open dialog may take focus until the user touches or types.
 * Radix's open-autofocus is only one source — `autoFocus`, `ref.focus()` in effects and timers also
 * pop the keyboard (+ iOS AutoFill bar) over half the dialog. One capture listener blurs them all;
 * the first pointerdown/keydown ends the guard (aoocommerce Modal, owner 8 Dec 2026).
 */
function useTouchFocusGuard(ref: React.RefObject<HTMLElement | null>) {
  React.useLayoutEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia('(pointer: coarse)').matches) return
    const isTyping = (el: EventTarget | null) => el instanceof HTMLElement && el.matches(TYPING)
    const active = document.activeElement
    if (isTyping(active) && ref.current?.contains(active as Node)) (active as HTMLElement).blur()
    const onFocusIn = (e: FocusEvent) => { if (isTyping(e.target)) (e.target as HTMLElement).blur() }
    const stop = () => {
      document.removeEventListener('focusin', onFocusIn, true)
      document.removeEventListener('pointerdown', stop, true)
      document.removeEventListener('keydown', stop, true)
    }
    document.addEventListener('focusin', onFocusIn, true)
    document.addEventListener('pointerdown', stop, true)
    document.addEventListener('keydown', stop, true)
    return stop
  }, [ref])
}

/**
 * Phone sheet (`html.app-sheets`, .sheet-* in globals.css): pull the handle or the title down to close.
 * Only the finger offset is written here (`--sheet-drag`); far or fast enough → `close()`.
 */
function useSheetDrag(el: HTMLElement | null, close: () => void) {
  const closeRef = React.useRef(close)
  closeRef.current = close
  React.useEffect(() => {
    if (!el || !document.documentElement.classList.contains('app-sheets') || !window.matchMedia('(max-width: 767px)').matches) return
    let startY = 0, startAt = 0, dy = 0, on = false
    const set = (px: number) => el.style.setProperty('--sheet-drag', `${px}px`)
    const start = (e: TouchEvent) => {
      const t = e.target as Element
      on = e.touches.length === 1 && el.scrollTop <= 0 && !!t.closest('.sheet-handle, [data-slot="dialog-header"]')
        && !t.closest('input, textarea, button, a')
      startY = e.touches[0].clientY
      startAt = Date.now()
      dy = 0
    }
    const move = (e: TouchEvent) => {
      if (!on) return
      dy = Math.max(0, e.touches[0].clientY - startY)
      if (dy > 0 && e.cancelable) e.preventDefault()
      el.dataset.dragging = 'true'
      set(dy)
    }
    const end = () => {
      if (!on) return
      on = false
      delete el.dataset.dragging
      if (dy > el.offsetHeight / 3 || (dy > 40 && dy / (Date.now() - startAt) > 0.5)) closeRef.current()
      // a dialog that refuses to close (saving …) springs back; a closing one leaves from where it is
      window.setTimeout(() => { if (el.dataset.state !== 'closed') set(0) }, 0)
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [el])
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  onPointerDownOutside,
  onInteractOutside,
  onEscapeKeyDown,
  onOpenAutoFocus,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
}) {
  const contentRef = React.useRef<HTMLDivElement | null>(null)
  const dragCloseRef = React.useRef<HTMLButtonElement>(null)
  useTouchFocusGuard(contentRef)
  // state, not the ref: Radix mounts the portal after this component's own effects have run
  const [sheet, setSheet] = React.useState<HTMLDivElement | null>(null)
  const setContent = React.useCallback((el: HTMLDivElement | null) => { contentRef.current = el; setSheet(el) }, [])
  useSheetDrag(sheet, () => dragCloseRef.current?.click())
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={setContent}
        data-slot="dialog-content"
        className={cn(
          "bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border p-6 shadow-lg duration-200 sm:max-w-lg",
          className
        )}
        onPointerDownOutside={(e) => { if (isFloatingTarget(e)) e.preventDefault(); onPointerDownOutside?.(e) }}
        onInteractOutside={(e) => { if (isFloatingTarget(e)) e.preventDefault(); onInteractOutside?.(e) }}
        // Esc with a date picker / floating panel open closes only that panel (it listens itself)
        onEscapeKeyDown={(e) => { if (document.querySelector('[data-floating-panel]')) e.preventDefault(); onEscapeKeyDown?.(e) }}
        // Touch screens: never focus a field on open — the keyboard (+ iOS AutoFill bar) would cover
        // half the dialog before the user asked to type (owner 8 Dec 2026, quick replies on iPhone)
        onOpenAutoFocus={(e) => { if (window.matchMedia('(pointer: coarse)').matches) e.preventDefault(); onOpenAutoFocus?.(e) }}
        {...props}
      >
        {showCloseButton && (
          <>
            <span className="sheet-handle" aria-hidden />
            <DialogPrimitive.Close ref={dragCloseRef} className="hidden" tabIndex={-1} aria-hidden />
          </>
        )}
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="ring-offset-background focus:ring-ring data-[state=open]:bg-accent data-[state=open]:text-muted-foreground absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
