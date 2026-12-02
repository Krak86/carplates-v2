import type { ReactNode } from 'react'

import Modal from '@/components/ui/Modal'

type Props = {
  title: string
  confirmLabel: string
  cancelLabel: string
  pending?: boolean
  onConfirm: () => void
  onClose: () => void
  children: ReactNode
}

/** Confirmation modal with a consequences body. Cancel is focused by default; Escape / backdrop cancel (never while pending). */
export default function ConfirmDialog({
  title,
  confirmLabel,
  cancelLabel,
  pending = false,
  onConfirm,
  onClose,
  children
}: Props): ReactNode {
  return (
    <Modal
      alert
      dismissible={!pending}
      labelledBy="confirm-dialog-title"
      describedBy="confirm-dialog-body"
      onClose={onClose}
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl">
        <h2 id="confirm-dialog-title" className="mb-3 text-lg font-semibold">
          {title}
        </h2>
        <div id="confirm-dialog-body" className="space-y-3 text-sm">
          {children}
        </div>
        <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-bg)] disabled:opacity-50"
          >
            {confirmLabel}
          </button>
          <button
            data-autofocus
            type="button"
            disabled={pending}
            onClick={onClose}
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-primary-fg)] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </Modal>
  )
}
