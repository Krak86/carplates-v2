import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useOfflineDataActions } from '@/components/use-offline-data-actions'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { toIntlLocale } from '@/lib/intl'

const MB = 1024 * 1024

export default function OfflineDataSettings(): ReactNode {
  const { t, i18n } = useTranslation()
  const { estimate, summary, modelsBytes, isClearing, clear, isClearingModels, clearModels } = useOfflineDataActions()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const formatSize = (bytes: number): string =>
    new Intl.NumberFormat(toIntlLocale(i18n.language), {
      style: 'unit',
      unit: 'megabyte',
      maximumFractionDigits: 1
    }).format(bytes / MB)

  const size = estimate ? formatSize(estimate.usage) : null
  const stores: { label: string; value: string }[] = []
  if (estimate?.cachesBytes != null) {
    stores.push({
      label: t('offline.store.cache', { count: summary?.images ?? 0 }),
      value: formatSize(estimate.cachesBytes)
    })
  }
  if (estimate?.indexedDbBytes != null) {
    stores.push({
      label: t('offline.store.saved', {
        history: summary?.history ?? 0,
        favorites: summary?.favorites ?? 0,
        comparisons: summary?.comparisons ?? 0
      }),
      value: formatSize(estimate.indexedDbBytes)
    })
  }

  return (
    <>
      <div className="mt-4 px-3 text-xs tracking-wide text-[var(--color-muted)] uppercase">
        {t('offline.settingsTitle')}
      </div>
      {size && <p className="px-3 text-sm text-[var(--color-muted)]">{t('offline.usage', { size })}</p>}
      {stores.length > 0 && (
        <ul className="space-y-1 px-3 text-xs text-[var(--color-muted)]">
          {stores.map(s => (
            <li key={s.label} className="flex justify-between gap-2">
              <span>{s.label}</span>
              <span className="shrink-0 tabular-nums">{s.value}</span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        disabled={isClearing}
        className="rounded-lg bg-[var(--color-surface)]/60 px-3 py-1.5 text-left text-sm text-[var(--color-muted)] transition-colors duration-200 hover:bg-[var(--color-surface)] hover:text-[var(--color-fg)] disabled:opacity-50"
      >
        {t('offline.clear')}
      </button>
      {!!modelsBytes && (
        <div className="flex items-center justify-between gap-2 px-3 text-xs text-[var(--color-muted)]">
          <span>{t('offline.models', { size: formatSize(modelsBytes) })}</span>
          <button
            type="button"
            onClick={clearModels}
            disabled={isClearingModels}
            className="shrink-0 underline hover:no-underline disabled:opacity-50"
          >
            {t('offline.modelsDelete')}
          </button>
        </div>
      )}

      {confirmOpen && (
        <ConfirmDialog
          title={t('offline.clearDialog.title')}
          confirmLabel={t('offline.clearDialog.confirm')}
          cancelLabel={t('offline.clearDialog.cancel')}
          pending={isClearing}
          onConfirm={() => {
            clear()
            setConfirmOpen(false)
          }}
          onClose={() => setConfirmOpen(false)}
        >
          <div>
            <p className="mb-1 font-medium">{t('offline.clearDialog.removedTitle')}</p>
            <ul className="list-disc space-y-1 pl-5 text-[var(--color-muted)]">
              <li>{t('offline.clearDialog.removedImages')}</li>
              <li>{t('offline.clearDialog.removedReload')}</li>
            </ul>
          </div>
          <div>
            <p className="mb-1 font-medium">{t('offline.clearDialog.keptTitle')}</p>
            <ul className="list-disc space-y-1 pl-5 text-[var(--color-muted)]">
              <li>{t('offline.clearDialog.keptSaved')}</li>
              <li>{t('offline.clearDialog.keptApp')}</li>
            </ul>
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}
