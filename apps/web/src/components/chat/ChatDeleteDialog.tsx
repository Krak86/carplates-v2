import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Modal from '@/components/ui/Modal'

type Props = {
  /** The title of the one conversation to delete, or `null` for "delete all". */
  title: string | null
  /** How many conversations "delete all" removes. */
  count: number
  onConfirm: () => void
  onCancel: () => void
}

/** Asked before a kept conversation (or all of them) is deleted from this device. The only confirmation the chat has. */
export default function ChatDeleteDialog({ title, count, onConfirm, onCancel }: Props): ReactNode {
  const { t } = useTranslation()
  const all = title === null
  return (
    <Modal alert labelledBy="chat-delete-title" describedBy="chat-delete-body" onClose={onCancel}>
      <div className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl">
        <h2 id="chat-delete-title" className="mb-3 text-lg font-semibold">
          {all ? t('chat.delete.titleAll') : t('chat.delete.title')}
        </h2>
        <p id="chat-delete-body" className="text-sm break-words">
          {all ? t('chat.delete.bodyAll', { count }) : t('chat.delete.body', { title })}
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white"
          >
            {t('chat.delete.confirm')}
          </button>
          <button
            type="button"
            data-autofocus
            data-modal-close
            className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-bg)]"
          >
            {t('chat.delete.cancel')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
