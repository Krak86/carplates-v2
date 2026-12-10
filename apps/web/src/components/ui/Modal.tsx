import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/lib/cn'
import { useDialogActions } from '@/components/ui/use-dialog-actions'

type Props = {
  onClose: () => void
  /** False while Escape and a backdrop click must not close (a pending request). Default true. */
  dismissible?: boolean
  /** id of the visible heading inside the dialog (preferred), else `label`. */
  labelledBy?: string
  label?: string
  describedBy?: string
  /** `alertdialog` for confirmations that interrupt the user. */
  alert?: boolean
  /** `fade` drops the panel's scale/translate (a full-screen viewer). Default `scale`. */
  motion?: 'scale' | 'fade'
  /** Return false to veto a close (Escape, backdrop, a `data-modal-close` click) and ask first; the modal stays open. */
  beforeClose?: () => boolean
  /** Layout of the full-screen dialog box (alignment, padding, `backdrop:` colour). The panel is the child. */
  className?: string
  children: ReactNode
}

const BASE = 'modal-dialog m-0 h-full max-h-none w-full max-w-none border-0 bg-transparent text-inherit open:flex'
const DEFAULT_LAYOUT = 'items-center justify-center p-4 backdrop:bg-black/60'

/**
 * The one modal: a native `<dialog>` opened with `showModal()`, so the browser provides the focus trap, the inert
 * background, Escape and the top layer. Focus returns to the trigger on close; put `data-autofocus` on the element that
 * should take focus first (else the first focusable one does). Scroll lock is `body:has(dialog[open])` in global.css.
 * Enter/exit motion is `.modal-dialog` in global.css; dismiss buttons inside use `data-modal-close` (not `onClose`) to animate out.
 * Portaled to `body`: an `inert` or transformed ancestor would otherwise disable or contain it.
 */
export default function Modal({
  onClose,
  dismissible = true,
  labelledBy,
  label,
  describedBy,
  alert = false,
  motion = 'scale',
  beforeClose,
  className = DEFAULT_LAYOUT,
  children
}: Props): ReactNode {
  const { ref, handleKeyDown, handleCancel, handlePointerDown, handleClick } = useDialogActions({
    onClose,
    dismissible,
    beforeClose
  })

  return createPortal(
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events -- backdrop click is a mouse convenience; Escape (cancel) and the panel's own close button are the keyboard path
    <dialog
      ref={ref}
      role={alert ? 'alertdialog' : undefined}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      aria-describedby={describedBy}
      onCancel={handleCancel}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      data-motion={motion}
      className={cn(BASE, className)}
    >
      {children}
    </dialog>,
    document.body
  )
}
