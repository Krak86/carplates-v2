import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/cn'
import { toIntlLocale } from '@/lib/intl'

type Props = {
  /** When the saved copy was fetched (ms). */
  updatedAt: number
  /** Laid over the hero photo (no layout space) instead of sitting in the flow. */
  overlay?: boolean
}

/** "Saved copy from …, data may be outdated". Dismissible; as an overlay it takes no space, so it never shifts the page. */
export default function SavedCopyNotice({ updatedAt, overlay = false }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const [dismissed, setDismissed] = useState(false)

  if (dismissed) return null

  const date = new Date(updatedAt).toLocaleString(toIntlLocale(i18n.language), {
    dateStyle: 'medium',
    timeStyle: 'short'
  })

  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-2 rounded-md border border-amber-500/40 px-2.5 py-1.5 text-sm font-medium',
        overlay
          ? 'absolute inset-x-2 bottom-12 z-10 bg-black/75 text-amber-300 backdrop-blur-sm'
          : 'w-full max-w-content bg-amber-500/15 text-amber-800 dark:text-amber-300'
      )}
    >
      <span className="min-w-0 flex-1">{t('offline.savedCopy', { date })}</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={t('offline.savedCopyClose')}
        className="-my-0.5 shrink-0 rounded px-1.5 text-lg leading-none hover:bg-white/10"
      >
        ×
      </button>
    </div>
  )
}
