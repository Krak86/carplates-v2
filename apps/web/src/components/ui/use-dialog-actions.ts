import { useEffect, useRef } from 'react'
import type { KeyboardEvent, MouseEvent, PointerEvent, SyntheticEvent } from 'react'

type Options = {
  onClose: () => void
  /** False while Escape and a backdrop click must not close (e.g. a request is pending). */
  dismissible: boolean
  /** Called before a close starts; return false to veto it (the caller then asks, e.g. "keep the conversation?"). */
  beforeClose?: () => boolean
}

/** Longest exit we wait for: the CSS duration is ~180 ms, so a missed `transitionend` never strands the dialog. */
const EXIT_FALLBACK_MS = 400
/** Escape that leaves browser fullscreen can also reach the dialog as `cancel`: a cancel this soon after (or during) fullscreen is that same keypress. */
const FULLSCREEN_ESCAPE_MS = 300
/** Marks an element inside the panel that dismisses the modal (with the exit animation) instead of calling `onClose` itself. */
export const MODAL_CLOSE_ATTR = 'data-modal-close'

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'

/** True when the panel has a CSS transition to wait for (not under `prefers-reduced-motion`, not in jsdom). */
function hasExitTransition(dialog: HTMLDialogElement): boolean {
  const panel = dialog.firstElementChild
  if (!panel) return false
  return getComputedStyle(panel)
    .transitionDuration.split(',')
    .some(d => parseFloat(d) > 0)
}

/**
 * Side effects of the shared modal on a native `<dialog>`: `showModal()` on mount (the browser gives the focus trap, the
 * inert background and the top layer), the `[data-autofocus]` element focused once the dialog is open, and `close()` on
 * unmount so focus returns to the trigger. Escape (`cancel`), a click on the backdrop and a click on a
 * `[data-modal-close]` element go through `requestClose`: it sets `data-closing` (the CSS exit transition) and calls
 * `onClose` after `transitionend` (timeout fallback; at once without a transition). The native close is always prevented
 * so React owns the open state.
 */
export function useDialogActions({ onClose, dismissible, beforeClose }: Options) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedOnBackdropRef = useRef(false)
  const onCloseRef = useRef(onClose)
  const beforeCloseRef = useRef(beforeClose)
  const closingRef = useRef(false)
  const cleanupExitRef = useRef<(() => void) | null>(null)
  const fullscreenExitedAtRef = useRef(0)

  useEffect(() => {
    onCloseRef.current = onClose
    beforeCloseRef.current = beforeClose
  })

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    // Captured before showModal moves focus: React removes the dialog from the DOM before this cleanup runs, and a
    // removed dialog no longer returns focus on close(), so the trigger is refocused by hand.
    const opener = document.activeElement
    if (!dialog.open) dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return (): void => {
      cleanupExitRef.current?.()
      if (dialog.open) dialog.close()
      const lost = !document.activeElement || document.activeElement === document.body
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  useEffect(() => {
    const handleFullscreen = (): void => {
      if (!document.fullscreenElement) fullscreenExitedAtRef.current = Date.now()
    }
    document.addEventListener('fullscreenchange', handleFullscreen)
    return (): void => document.removeEventListener('fullscreenchange', handleFullscreen)
  }, [])

  const requestClose = (): void => {
    const dialog = ref.current
    if (!dialog || closingRef.current) return
    if (beforeCloseRef.current && !beforeCloseRef.current()) return
    closingRef.current = true
    if (!hasExitTransition(dialog)) {
      onCloseRef.current()
      return
    }
    dialog.setAttribute('data-closing', '')
    const finish = (): void => {
      cleanupExitRef.current?.()
      onCloseRef.current()
    }
    const handleEnd = (e: Event): void => {
      if ((e.target as Element).parentElement === dialog) finish()
    }
    const timer = setTimeout(finish, EXIT_FALLBACK_MS)
    dialog.addEventListener('transitionend', handleEnd)
    cleanupExitRef.current = (): void => {
      clearTimeout(timer)
      dialog.removeEventListener('transitionend', handleEnd)
      cleanupExitRef.current = null
    }
  }

  const handleCancel = (e: SyntheticEvent): void => {
    e.preventDefault()
    // Escape that leaves fullscreen (e.g. the race game) only leaves fullscreen; a second Escape closes the dialog.
    if (document.fullscreenElement || Date.now() - fullscreenExitedAtRef.current < FULLSCREEN_ESCAPE_MS) return
    if (dismissible) requestClose()
  }

  // A text selection that starts inside the panel and ends on the backdrop must not close the dialog.
  const handlePointerDown = (e: PointerEvent<HTMLDialogElement>): void => {
    pressedOnBackdropRef.current = e.target === e.currentTarget
  }

  const handleClick = (e: MouseEvent<HTMLDialogElement>): void => {
    // Portaled dialogs still bubble through the React tree (a section header would toggle).
    e.stopPropagation()
    if (e.target === e.currentTarget) {
      if (pressedOnBackdropRef.current && dismissible) requestClose()
      return
    }
    if ((e.target as Element).closest(`[${MODAL_CLOSE_ATTR}]`)) requestClose()
  }

  // Tab wraps inside the dialog; the native trap would hand focus to the browser UI (address bar) after the last control. Escape still leaves.
  const handleKeyDown = (e: KeyboardEvent<HTMLDialogElement>): void => {
    const dialog = ref.current
    if (e.key !== 'Tab' || !dialog || (e.target as Element).closest('dialog') !== dialog) return
    const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      el => !el.hasAttribute('disabled') && el.checkVisibility()
    )
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) return
    if (e.shiftKey && (e.target === first || e.target === dialog)) last.focus()
    else if (!e.shiftKey && e.target === last) first.focus()
    else return
    e.preventDefault()
  }

  return { ref, handleKeyDown, handleCancel, handlePointerDown, handleClick }
}
