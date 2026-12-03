import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import ClearDeviceCheckbox from '@/components/auth/ClearDeviceCheckbox'
import Modal from '@/components/ui/Modal'

type Props = {
  pending: boolean
  failed: boolean
  onConfirm: (clearDevice: boolean) => void
  onClose: () => void
}

/** Sign-out confirmation (a mis-click guard). "Stay signed in" is focused by default; Escape / backdrop cancel (never while pending). */
export default function SignOutDialog({ pending, failed, onConfirm, onClose }: Props): ReactNode {
  const { t } = useTranslation()
  const [clearDevice, setClearDevice] = useState(false)

  return (
    <Modal alert dismissible={!pending} labelledBy="sign-out-title" describedBy="sign-out-body" onClose={onClose}>
      <div className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl">
        <h2 id="sign-out-title" className="mb-3 text-lg font-semibold">
          <span aria-hidden>🚪</span> {t('auth.logout.title')}
        </h2>

        <div id="sign-out-body" className="space-y-3 text-sm">
          <div>
            <p className="mb-1 font-medium">{t('auth.logout.stayTitle')}</p>
            <ul className="list-disc space-y-1 pl-5 text-[var(--color-muted)]">
              <li>{t('auth.logout.stayFavorites')}</li>
              <li>{t('auth.logout.staySync')}</li>
              <li>{t('auth.logout.stayNoLogin')}</li>
            </ul>
          </div>
          <div>
            <p className="mb-1 font-medium">{t('auth.logout.leaveTitle')}</p>
            <ul className="list-disc space-y-1 pl-5 text-[var(--color-muted)]">
              <li>{t('auth.logout.leaveSync')}</li>
              <li>{t('auth.logout.leaveSafe')}</li>
            </ul>
          </div>
          <ClearDeviceCheckbox checked={clearDevice} disabled={pending} onChange={setClearDevice} />
        </div>

        {failed && (
          <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
            {t('auth.logout.error')}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            type="button"
            disabled={pending}
            onClick={() => onConfirm(clearDevice)}
            className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-bg)] disabled:opacity-50"
          >
            {t('auth.signOut')}
          </button>
          <button
            data-autofocus
            type="button"
            disabled={pending}
            data-modal-close
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-primary-fg)] disabled:opacity-50"
          >
            {t('auth.logout.cancel')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
