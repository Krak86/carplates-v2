import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { THEFT_MIN_CASES, THEFT_MIN_FLEET, theftHasEnoughData } from '@carplates/shared'

import { formatDay, formatPer10k } from '@/components/theft/helpers'
import Card from '@/components/ui/Card'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { toIntlLocale } from '@/lib/intl'
import { theftQuery } from '@/lib/queries'

type Props = {
  /** Catalog slugs of the model page. */
  make: string
  model: string
}

/**
 * "Wanted for theft" block of `/cars/:make/:model`: cases of the National Police wanted list against the registered fleet
 * (`/api/wanted/theft`), worded as a count, never a verdict. Online-only; renders nothing offline, while loading, on an error or
 * for a model without a single case; a model below the minimum sample says so instead of showing a rate.
 */
export default function TheftBlock({ make, model }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const online = useOnlineStatus()
  const query = useQuery({ ...theftQuery(make, model), enabled: online })
  const cell = query.data?.model
  if (!query.data || !cell || cell.cases === 0) return null

  const locale = toIntlLocale(i18n.language)
  const number = new Intl.NumberFormat(locale)
  const date = query.data.asOf ? formatDay(query.data.asOf, locale) : '-'
  const enough = theftHasEnoughData(cell)
  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">{t('theft.title')}</h2>
      <p className="text-base">
        {enough
          ? t('theft.summary', {
              cases: number.format(cell.cases),
              fleet: number.format(cell.fleet),
              rate: formatPer10k(cell, locale),
              average: formatPer10k(query.data.overall, locale),
              date
            })
          : t('theft.notEnough', {
              cases: number.format(THEFT_MIN_CASES),
              fleet: number.format(THEFT_MIN_FLEET),
              date
            })}
      </p>
      <p className="mt-2 text-xs text-[var(--color-muted)]">{t('theft.caveat')}</p>
    </Card>
  )
}
