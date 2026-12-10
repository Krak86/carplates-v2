import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Modal from '@/components/ui/Modal'

type Props = {
  onKeep: () => void
  onDiscard: () => void
  onStay: () => void
}

/** Asked when the drawer is closed with a conversation in it: keep it for later, throw it away, or stay. */
export default function ChatCloseDialog({ onKeep, onDiscard, onStay }: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <Modal alert labelledBy="chat-close-title" describedBy="chat-close-body" onClose={onStay}>
      <div className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl">
        <h2 id="chat-close-title" className="mb-3 text-lg font-semibold">
          {t('chat.closeDialog.title')}
        </h2>
        <p id="chat-close-body" className="text-sm">
          {t('chat.closeDialog.body')}
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <button
            type="button"
            data-autofocus
            onClick={onKeep}
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-primary-fg)]"
          >
            {t('chat.closeDialog.keep')}
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-bg)]"
          >
            {t('chat.closeDialog.discard')}
          </button>
          <button
            type="button"
            data-modal-close
            className="rounded-lg px-4 py-2 text-sm hover:bg-[var(--color-bg)] sm:mr-auto"
          >
            {t('chat.closeDialog.stay')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
