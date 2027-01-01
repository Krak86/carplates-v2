import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { toIntlLocale } from '@/lib/intl'
import { dataStatusQuery } from '@/lib/queries'
import { DATASETS } from '@/routes/data-status/datasets'
import { monthYearLabel } from '@/routes/stats/helpers'

/**
 * The slot's height, whatever it holds: the placeholder, the line (up to three rows on a narrow phone) or nothing after
 * a failed request. So the sections below never move.
 */
export const HOME_COUNTERS_BOX = 'flex min-h-17 w-full max-w-6xl items-center justify-center sm:min-h-7'

/** Home page: one line with the registry size, the number of sources and where the data ends. Mounted by `LazySection`. */
export default function HomeCounters(): ReactNode {
  const { t, i18n } = useTranslation()
  const status = useQuery(dataStatusQuery())
  const locale = toIntlLocale(i18n.language)

  const records = status.data?.counts.plates
  const lastDate = status.data?.registry.lastDate
  const date = lastDate ? monthYearLabel(lastDate, locale) : null

  return (
    <div className={HOME_COUNTERS_BOX}>
      {!!records && date && (
        <Link
          viewTransition
          to="/data-status"
          className="rounded bg-[var(--color-bg)]/85 px-2 py-1 text-center text-sm text-[var(--color-muted)] underline-offset-2 backdrop-blur-sm hover:underline"
        >
          {t('home.counters', {
            records: new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(records),
            sources: DATASETS.length,
            date
          })}
        </Link>
      )}
    </div>
  )
}
