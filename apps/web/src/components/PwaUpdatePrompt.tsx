import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { usePwaActions } from '@/components/use-pwa-actions'

export default function PwaUpdatePrompt(): ReactNode {
  const { t } = useTranslation()
  const { needRefresh, offlineReady, updating, handleUpdate, handleUpdateAndView, handleDismiss } = usePwaActions()

  if (!needRefresh && !offlineReady && !updating) return null

  // Low-key cue while the new version downloads: nothing for the user to act on, so no card, just a top bar and a chip.
  if (updating && !needRefresh && !offlineReady) {
    return (
      <>
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden">
          <div className="h-full animate-update-bar w-2/5 bg-[var(--color-primary)]" />
        </div>

        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)]/95 px-3 py-1 text-xs text-[var(--color-muted)] shadow-md backdrop-blur-md"
        >
          {t('pwa.updating')}
        </div>
      </>
    )
  }

  return (
    <div
      role="status"
      className="fixed right-4 bottom-4 left-4 z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]/95 px-4 py-3 text-sm shadow-lg backdrop-blur-md"
    >
      <span className="flex-1">{needRefresh ? t('pwa.updateAvailable') : t('pwa.offlineReady')}</span>

      {needRefresh && (
        <button
          type="button"
          onClick={handleUpdate}
          className="rounded-md bg-[var(--color-primary)] px-3 py-1 font-medium text-[var(--color-primary-fg)] hover:opacity-90"
        >
          {t('pwa.update')}
        </button>
      )}

      <button
        type="button"
        onClick={handleDismiss}
        className="rounded-md px-2 py-1 text-[var(--color-muted)] hover:text-[var(--color-fg)]"
      >
        {needRefresh ? t('pwa.later') : t('pwa.close')}
      </button>

      {needRefresh && (
        <div className="basis-full">
          <button type="button" onClick={handleUpdateAndView} className="font-medium underline">
            {t('pwa.whatsNew')}
          </button>

          <p className="mt-1 text-xs text-[var(--color-muted)]">{t('pwa.whatsNewHint')}</p>
        </div>
      )}
    </div>
  )
}
