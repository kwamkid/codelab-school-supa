"use client"

/* Tooltip — the ONE hover label of the app (port of aoo-techstack/ui/templates/tooltip.tsx,
 * origin aoocommerce components/ui/Tooltip.tsx). Replaces html `title=""`.
 *
 *  - portal to <body> (never clipped by overflow-hidden cards/panels/modals)
 *  - flips to the other side when there's no room · shifts away from screen edges (arrow follows)
 *  - wrapper is `display: contents` → no extra box, layout of the call site never moves,
 *    and the trigger does NOT need forwardRef (works around PopoverTrigger, plain spans…)
 *  - mobile: long-press 400ms → shows 2.5s, then swallows the click that follows
 *  - scroll / resize while showing = hide (never floats in the wrong place)
 *  - a button that can be `disabled` → `box="inline-flex"` (disabled buttons fire no pointer events)
 *
 *   <Tooltip label="ลบ"><Button size="icon"><Trash2 /></Button></Tooltip>
 *   <Tooltip label={name} onlyWhenClipped><span className="truncate">{name}</span></Tooltip>
 */

import * as React from "react"
import { createPortal } from "react-dom"

import { cn } from "@/lib/utils"

const GAP = 8
const EDGE = 8
const ARROW_INSET = 10
const SHOW_DELAY = 300
const LONG_PRESS = 400
const TOUCH_LINGER = 2500

type Side = "top" | "right" | "bottom" | "left"

interface TooltipProps {
  /** Text/node to show — `\n` in a string = new line · empty = no tooltip */
  label: React.ReactNode
  children: React.ReactNode
  /** Preferred side — flips when there is no room */
  side?: Side
  /** Kept for API compatibility (tooltip always centres on the trigger, then avoids edges) */
  align?: "start" | "center" | "end"
  delayDuration?: number
  /** Kept for API compatibility — the wrapper never adds a box, so it has no effect */
  asChild?: boolean
  contentClassName?: string
  /** `inline-flex` = a real box, needed when the trigger is a button that can be disabled */
  box?: "contents" | "inline-flex"
  /** Only show when the first child's text is actually truncated / line-clamped */
  onlyWhenClipped?: boolean
}

interface Pos {
  top: number
  left: number
  side: Side
  /** arrow offset along the cross axis when the box was pushed off an edge (px) */
  arrow: number
}

function anchorRect(host: HTMLElement | null): DOMRect | null {
  if (!host) return null
  const own = host.getBoundingClientRect()
  if (own.width || own.height) return own
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const kid of Array.from(host.children)) {
    const k = kid.getBoundingClientRect()
    if (!k.width && !k.height) continue
    left = Math.min(left, k.left)
    top = Math.min(top, k.top)
    right = Math.max(right, k.right)
    bottom = Math.max(bottom, k.bottom)
  }
  if (left === Infinity) return null
  return new DOMRect(left, top, right - left, bottom - top)
}

const anchorEl = (host: HTMLElement | null): HTMLElement | null =>
  (host?.firstElementChild as HTMLElement | null) ?? host

function isKeyboardFocus(el: EventTarget | null): boolean {
  const node = el as HTMLElement | null
  if (!node?.matches) return false
  try { return node.matches(":focus-visible") } catch { return true }
}

/** Thai tone marks stack high → scrollHeight exceeds the box by ~2px without real clipping */
function isClipped(el: HTMLElement | null): boolean {
  if (!el) return false
  if (getComputedStyle(el).whiteSpace === "nowrap") return el.scrollWidth > el.clientWidth + 1
  return el.scrollHeight > el.clientHeight + 4
}

const useIsoLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

function place(rect: DOMRect, tw: number, th: number, want: Side): Pos {
  const vw = window.innerWidth, vh = window.innerHeight
  const fits: Record<Side, boolean> = {
    top: rect.top >= th + GAP,
    bottom: vh - rect.bottom >= th + GAP,
    left: rect.left >= tw + GAP,
    right: vw - rect.right >= tw + GAP,
  }
  const opposite: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" }
  const side = fits[want] || !fits[opposite[want]] ? want : opposite[want]

  if (side === "top" || side === "bottom") {
    const center = rect.left + rect.width / 2
    const half = tw / 2
    const min = EDGE + half, max = vw - EDGE - half
    const left = max < min ? vw / 2 : Math.min(Math.max(center, min), max)
    const limit = Math.max(0, half - ARROW_INSET)
    return {
      side,
      left,
      top: side === "top" ? rect.top - GAP : rect.bottom + GAP,
      arrow: Math.min(limit, Math.max(-limit, center - left)),
    }
  }
  const center = rect.top + rect.height / 2
  const half = th / 2
  const min = EDGE + half, max = vh - EDGE - half
  const top = max < min ? vh / 2 : Math.min(Math.max(center, min), max)
  const limit = Math.max(0, half - ARROW_INSET)
  return {
    side,
    top,
    left: side === "left" ? rect.left - GAP : rect.right + GAP,
    arrow: Math.min(limit, Math.max(-limit, center - top)),
  }
}

const TRANSFORM: Record<Side, string> = {
  top: "translate(-50%, -100%)",
  bottom: "translate(-50%, 0)",
  left: "translate(-100%, -50%)",
  right: "translate(0, -50%)",
}

const ARROW_CLASS: Record<Side, string> = {
  top: "-bottom-1 -translate-x-1/2",
  bottom: "-top-1 -translate-x-1/2",
  left: "-right-1 -translate-y-1/2",
  right: "-left-1 -translate-y-1/2",
}

function Tooltip({
  label,
  children,
  side = "top",
  delayDuration = SHOW_DELAY,
  contentClassName,
  box = "contents",
  onlyWhenClipped = false,
}: TooltipProps) {
  const [visible, setVisible] = React.useState(false)
  const [pos, setPos] = React.useState<Pos | null>(null)
  const hostRef = React.useRef<HTMLSpanElement>(null)
  const tipRef = React.useRef<HTMLDivElement>(null)
  const showTimer = React.useRef<number | null>(null)
  const hideTimer = React.useRef<number | null>(null)
  const swallowClick = React.useRef(false)
  const tipId = React.useId()
  const empty = label === null || label === undefined || label === "" || label === false

  const clearTimers = React.useCallback(() => {
    if (showTimer.current) { clearTimeout(showTimer.current); showTimer.current = null }
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null }
  }, [])

  const hide = React.useCallback(() => {
    clearTimers()
    setVisible(false)
    setPos(null)
  }, [clearTimers])

  React.useEffect(() => clearTimers, [clearTimers])

  // label cleared while showing (e.g. sidebar expanded) → hide
  React.useEffect(() => { if (empty) hide() }, [empty, hide])

  useIsoLayoutEffect(() => {
    if (!visible) return
    const rect = anchorRect(hostRef.current)
    const tip = tipRef.current
    if (!rect || !tip) return
    const next = place(rect, tip.offsetWidth, tip.offsetHeight, side)
    setPos(prev =>
      prev && prev.top === next.top && prev.left === next.left && prev.side === next.side && prev.arrow === next.arrow
        ? prev
        : next,
    )
  }, [visible, side, label])

  React.useEffect(() => {
    if (!visible) return
    window.addEventListener("scroll", hide, true)
    window.addEventListener("resize", hide)
    return () => {
      window.removeEventListener("scroll", hide, true)
      window.removeEventListener("resize", hide)
    }
  }, [visible, hide])

  React.useEffect(() => {
    const el = anchorEl(hostRef.current)
    if (!el) return
    if (!visible) { el.removeAttribute("aria-describedby"); return }
    el.setAttribute("aria-describedby", tipId)
    return () => el.removeAttribute("aria-describedby")
  }, [visible, tipId])

  if (empty) return <>{children}</>

  const worthShowing = () => !onlyWhenClipped || isClipped(anchorEl(hostRef.current))

  const content =
    typeof label === "string" && label.includes("\n")
      ? label.split("\n").map((line, i) => <div key={i}>{line}</div>)
      : label

  const vertical = pos ? pos.side === "top" || pos.side === "bottom" : true

  return (
    <span
      ref={hostRef}
      style={box === "contents" ? { display: "contents" } : undefined}
      className={box === "inline-flex" ? "inline-flex" : undefined}
      onPointerEnter={e => {
        if (e.pointerType === "touch") return
        clearTimers()
        showTimer.current = window.setTimeout(() => { if (worthShowing()) setVisible(true) }, delayDuration)
      }}
      onPointerLeave={hide}
      onPointerDown={e => {
        swallowClick.current = false
        clearTimers()
        if (e.pointerType !== "touch") { hide(); return }
        showTimer.current = window.setTimeout(() => {
          showTimer.current = null
          if (!worthShowing()) return
          swallowClick.current = true
          setVisible(true)
          hideTimer.current = window.setTimeout(() => {
            swallowClick.current = false
            hide()
          }, TOUCH_LINGER)
        }, LONG_PRESS)
      }}
      onPointerUp={e => {
        if (e.pointerType !== "touch") return
        if (showTimer.current) { clearTimeout(showTimer.current); showTimer.current = null }
      }}
      onPointerCancel={() => { if (!swallowClick.current) hide() }}
      onFocus={e => { if (isKeyboardFocus(e.target) && worthShowing()) setVisible(true) }}
      onBlur={hide}
      onClickCapture={e => {
        if (!swallowClick.current) return
        swallowClick.current = false
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      {children}
      {visible && typeof document !== "undefined" && createPortal(
        <div
          ref={tipRef}
          id={tipId}
          role="tooltip"
          className="tooltip-layer"
          style={pos
            ? { top: pos.top, left: pos.left, transform: TRANSFORM[pos.side] }
            : { top: 0, left: 0, visibility: "hidden" }}
        >
          <div className={cn("tooltip-box", contentClassName)}>
            {content}
            <div
              className={cn("tooltip-arrow", ARROW_CLASS[pos?.side ?? side])}
              style={vertical
                ? { left: `calc(50% + ${pos?.arrow ?? 0}px)` }
                : { top: `calc(50% + ${pos?.arrow ?? 0}px)` }}
            />
          </div>
        </div>,
        document.body,
      )}
    </span>
  )
}

/** Kept so app/layout.tsx keeps compiling — the tooltip needs no provider any more */
function TooltipProvider({ children }: { children: React.ReactNode; delayDuration?: number }) {
  return <>{children}</>
}

export { Tooltip, TooltipProvider }
export type { TooltipProps }
