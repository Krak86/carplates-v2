import { useEffect, useRef } from 'react'
import type { MouseEvent, PointerEvent, SyntheticEvent } from 'react'

type Options = {
  onClose: () => void
  /** False while Escape and a backdrop click must not close (e.g. a request is pending). */
  dismissible: boolean
}

/**
 * Side effects of the shared modal on a native `<dialog>`: `showModal()` on mount (the browser gives the focus trap, the
 * inert background and the top layer), the `[data-autofocus]` element focused once the dialog is open, and `close()` on
 * unmount so focus returns to the trigger. Escape (`cancel`) and a click on the backdrop go through `onClose` only when
 * `dismissible`; the native close is always prevented so React owns the open state.
 */
export function useDialogActions({ onClose, dismissible }: Options) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedOnBackdropRef = useRef(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return (): void => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const handleCancel = (e: SyntheticEvent): void => {
    e.preventDefault()
    if (dismissible) onClose()
  }

  // A text selection that starts inside the panel and ends on the backdrop must not close the dialog.
  const handlePointerDown = (e: PointerEvent<HTMLDialogElement>): void => {
    pressedOnBackdropRef.current = e.target === e.currentTarget
  }

  const handleClick = (e: MouseEvent<HTMLDialogElement>): void => {
    // Portaled dialogs still bubble through the React tree (a section header would toggle).
    e.stopPropagation()
    if (e.target === e.currentTarget && pressedOnBackdropRef.current && dismissible) onClose()
  }

  return { ref, handleCancel, handlePointerDown, handleClick }
}
