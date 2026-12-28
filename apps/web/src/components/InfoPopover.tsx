import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

type Props = {
  label: string
  title: string
  children: ReactNode
  /** Replaces the round "?" as the thing to hover / tap (a chip); `triggerClassName` then styles the button. */
  trigger?: ReactNode
  triggerClassName?: string
  /** Hover-only mode: wraps an existing chip (a link or button of its own) instead of rendering a button — no click pinning. */
  anchor?: ReactNode
  /** Starts pinned open (a shared link); the body is still mounted only while open. */
  defaultOpen?: boolean
}

// Same timing as FieldInfoButton, whose hover/pin logic this mirrors for static content.
const HOVER_CLOSE_DELAY_MS = 1000
const HOVER_OPEN_DELAY_MS = 400

const PANEL_WIDTH = 320 // w-80
const PANEL_MAX_HEIGHT = 320 // max-h-80
const VIEWPORT_MARGIN = 16

type Placement = { left: number; top?: number; bottom?: number; maxHeight: number; host: HTMLElement }

/**
 * "?" button that opens a static explanatory panel on hover or click/tap — a
 * content-agnostic sibling of FieldInfoButton (which is stats-query-driven).
 *
 * The panel is portaled to `document.body` (inside a modal `<dialog>`: to that dialog, the rest of the page is inert) and positioned with `fixed` coordinates
 * computed from the button's own bounding rect, clamped to the viewport — rendering
 * it inline (`absolute` inside the trigger) let any ancestor's `overflow: hidden`
 * (e.g. ResultCard's clipped watermark layer) truncate it before you could scroll
 * to the rest of it. Flips to open upward, and shrinks `max-height` to whatever
 * space is actually available in whichever direction it opens, so it can never
 * extend past the viewport edge.
 */
export default function InfoPopover({
  label,
  title,
  children,
  trigger,
  triggerClassName,
  anchor,
  defaultOpen = false
}: Props): ReactNode {
  const { t } = useTranslation()
  const [hovering, setHovering] = useState(false)
  const [pinned, setPinned] = useState(defaultOpen)
  const visible = hovering || pinned
  const panelId = useId()
  const buttonRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<Placement | null>(null)
  const closeTimeoutRef = useRef<number | null>(null)
  const openTimeoutRef = useRef<number | null>(null)
  const suppressFocusOpenRef = useRef(false)

  function cancelScheduledClose(): void {
    if (closeTimeoutRef.current === null) return
    window.clearTimeout(closeTimeoutRef.current)
    closeTimeoutRef.current = null
  }

  function scheduleClose(): void {
    cancelScheduledClose()
    closeTimeoutRef.current = window.setTimeout(() => setHovering(false), HOVER_CLOSE_DELAY_MS)
  }

  function cancelScheduledOpen(): void {
    if (openTimeoutRef.current === null) return
    window.clearTimeout(openTimeoutRef.current)
    openTimeoutRef.current = null
  }

  function scheduleOpen(): void {
    cancelScheduledOpen()
    openTimeoutRef.current = window.setTimeout(() => setHovering(true), HOVER_OPEN_DELAY_MS)
  }

  function handlePointerEnter(): void {
    cancelScheduledClose()
    scheduleOpen()
  }

  function handlePointerLeave(): void {
    cancelScheduledOpen()
    scheduleClose()
  }

  function handleClose(): void {
    cancelScheduledClose()
    cancelScheduledOpen()
    setPinned(false)
    setHovering(false)
  }

  useLayoutEffect(
    () => (): void => {
      cancelScheduledClose()
      cancelScheduledOpen()
    },
    []
  )

  useLayoutEffect(() => {
    if (!visible || !buttonRef.current) {
      setPlacement(null)
      return
    }
    const rect = buttonRef.current.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN
    const spaceAbove = rect.top - VIEWPORT_MARGIN
    const openAbove = spaceAbove > spaceBelow

    let left = rect.left
    left = Math.min(left, window.innerWidth - PANEL_WIDTH - VIEWPORT_MARGIN)
    left = Math.max(left, VIEWPORT_MARGIN)

    setPlacement({
      left,
      host: buttonRef.current.closest('dialog') ?? document.body,
      maxHeight: Math.min(PANEL_MAX_HEIGHT, openAbove ? spaceAbove : spaceBelow),
      ...(openAbove ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 })
    })
  }, [visible])

  useLayoutEffect(() => {
    if (!visible) return
    // The panel is fixed-positioned from a one-time measurement, so a scroll
    // anywhere ELSE on the page would visually detach it from its button —
    // close it then; reopening re-measures. Scrolling inside the panel's own
    // (scroll events don't bubble, but this capture-phase listener still sees
    // them) `overflow-y-auto` content must NOT count as "elsewhere".
    function handleScroll(e: Event): void {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) return
      handleClose()
    }
    // Escape dismisses a hover/focus-opened panel too (WCAG 1.4.13), not only a pinned one.
    // Inside a dialog the same key would also close the dialog, so it is consumed here (capture phase, before anyone else).
    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key !== 'Escape') return
      if (buttonRef.current?.closest('dialog')) {
        e.preventDefault()
        e.stopPropagation()
        if (panelRef.current?.contains(document.activeElement)) focusTriggerQuietly()
      }
      handleClose()
    }
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleClose)
    document.addEventListener('keydown', handleKeyDown, true)
    return (): void => {
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleClose)
      document.removeEventListener('keydown', handleKeyDown, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleClose is stable enough for this listener's lifetime
  }, [visible])

  useLayoutEffect(() => {
    if (!pinned) return
    function handlePointerDown(e: PointerEvent): void {
      const target = e.target as Node
      if (buttonRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      setPinned(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return (): void => {
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [pinned])

  // Returning focus to the trigger must not count as a hover/focus-open (it would reopen the panel just closed).
  function focusTriggerQuietly(): void {
    suppressFocusOpenRef.current = true
    buttonRef.current?.focus()
    suppressFocusOpenRef.current = false
  }

  // Keyboard focus alone does not open the panel (it covered the content next to the trigger on every Tab stop,
  // owner pass 2026-12-03): Enter / Space / click pin it open, Escape closes it.
  function handleTriggerFocus(): void {
    if (suppressFocusOpenRef.current) return
    cancelScheduledClose()
    cancelScheduledOpen()
  }

  function focusables(): HTMLElement[] {
    return [
      ...(panelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]') ?? [])
    ]
  }

  // The panel is portaled to <body>, so Tab from the trigger would skip it: move focus in by hand (pinning it
  // so the trigger's blur does not close it), and hand focus back to the trigger when Tab leaves either end.
  function handleTriggerKeyDown(e: ReactKeyboardEvent<HTMLElement>): void {
    if (e.key !== 'Tab' || e.shiftKey || !visible) return
    const first = focusables()[0]
    if (!first) return
    e.preventDefault()
    setPinned(true)
    first.focus()
  }

  function handlePanelKeyDown(e: ReactKeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'Escape') {
      focusTriggerQuietly()
      return
    }
    if (e.key !== 'Tab') return
    const items = focusables()
    const edge = e.shiftKey ? items[0] : items.at(-1)
    if (items.length > 0 && document.activeElement !== edge) return
    if (e.shiftKey) {
      e.preventDefault()
      focusTriggerQuietly()
      return
    }
    // Forward Tab off the last control: close and park focus on the trigger, so the browser's Tab continues to
    // whatever follows the trigger (no loop back into the panel).
    handleClose()
    focusTriggerQuietly()
  }

  const hoverHandlers = {
    onMouseEnter: handlePointerEnter,
    onMouseLeave: handlePointerLeave,
    onFocus: handleTriggerFocus,
    onBlur: () => {
      cancelScheduledOpen()
      setHovering(false)
    }
  }

  return (
    <>
      {anchor ? (
        <span ref={buttonRef} className="inline-flex" {...hoverHandlers}>
          {anchor}
        </span>
      ) : (
        <button
          ref={buttonRef as RefObject<HTMLButtonElement>}
          type="button"
          aria-label={label}
          aria-expanded={visible}
          aria-controls={visible ? panelId : undefined}
          onClick={() => setPinned(v => !v)}
          onKeyDown={handleTriggerKeyDown}
          onMouseEnter={handlePointerEnter}
          onMouseLeave={handlePointerLeave}
          onFocus={handleTriggerFocus}
          onBlur={() => {
            cancelScheduledOpen()
            setHovering(false)
          }}
          className={
            triggerClassName ??
            'inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)]/15 text-xs leading-none font-bold text-[var(--color-primary-text)] hover:bg-[var(--color-primary)]/30 pointer-coarse:relative pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:-inset-y-3 pointer-coarse:after:content-[""]'
          }
        >
          {trigger ?? '?'}
        </button>
      )}

      {visible &&
        placement &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="presentation"
            style={{ left: placement.left, top: placement.top, bottom: placement.bottom, width: PANEL_WIDTH }}
            className="fixed z-50 max-w-[calc(100vw-2rem)]"
            onMouseEnter={handlePointerEnter}
            onMouseLeave={handlePointerLeave}
            onKeyDown={handlePanelKeyDown}
          >
            <div
              role="tooltip"
              style={{ maxHeight: placement.maxHeight }}
              className="overflow-y-auto rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-sm shadow-lg"
            >
              <div className="mb-1 flex items-center justify-between gap-2 px-1.5">
                <span className="font-semibold">{title}</span>
                <button
                  type="button"
                  aria-label={t('field.infoClose')}
                  onClick={() => {
                    handleClose()
                    focusTriggerQuietly()
                  }}
                  className="text-[var(--color-muted)] hover:text-[var(--color-fg)] pointer-coarse:relative pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:content-['']"
                >
                  ✕
                </button>
              </div>
              <div className="px-1.5">{children}</div>
            </div>
          </div>,
          placement.host
        )}
    </>
  )
}
