import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Modal from '@/components/ui/Modal'

type Props = {
  /** The account's email, repeated back so it is unmistakable which account goes. */
  email: string
  /** Days the account can still be restored by signing in again. */
  graceDays: number
  pending: boolean
  failed: boolean
  onConfirm: () => void
  onClose: () => void
}

/** Permanent-deletion confirmation. Cancel is focused by default; Escape / backdrop cancel (never while deleting). */
export default function DeleteAccountDialog({
  email,
  graceDays,
  pending,
  failed,
  onConfirm,
  onClose
}: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <Modal
      alert
      dismissible={!pending}
      labelledBy="delete-account-title"
      describedBy="delete-account-body"
      onClose={onClose}
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl">
        <h2 id="delete-account-title" className="mb-1 text-lg font-semibold text-red-600 dark:text-red-400">
          <span aria-hidden>⚠️</span> {t('account.delete.title')}
        </h2>
        <p className="mb-3 truncate text-sm text-[var(--color-muted)]">{email}</p>

        <div id="delete-account-body" className="space-y-2 text-sm">
          <p className="font-medium">{t('account.delete.permanent', { days: graceDays })}</p>
          <ul className="list-disc space-y-1 pl-5 text-[var(--color-muted)]">
            <li>{t('account.delete.itemProfile')}</li>
            <li>{t('account.delete.itemFeatures')}</li>
            <li>{t('account.delete.itemSynced')}</li>
            <li>{t('account.delete.itemPhotos')}</li>
            <li>{t('account.delete.itemSessions')}</li>
          </ul>
          <p className="text-[var(--color-muted)]">{t('account.delete.localKept')}</p>
        </div>

        {failed && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{t('account.delete.error')}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button
            data-autofocus
            type="button"
            disabled={pending}
            data-modal-close
            className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-bg)] disabled:opacity-50"
          >
            {t('account.delete.cancel')}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {pending ? t('account.delete.deleting') : t('account.delete.confirm')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
