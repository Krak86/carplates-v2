import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { allAgesBand, bandHasData, formatAsOf } from '@/components/ownership/helpers'
import { useHoldingText } from '@/components/ownership/use-holding-text'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { toIntlLocale } from '@/lib/intl'
import { catalogLookupQuery, ownershipStatsQuery } from '@/lib/queries'

type Props = {
  brand: string | null | undefined
  model: string | null | undefined
}

/**
 * One muted line under the owners count of a result card: the median time one owner keeps this model, from the catalog
 * model's ownership rollup. Online-only; renders nothing without a catalog page, without enough tenures, or offline.
 */
export default function OwnershipLine({ brand, model }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const online = useOnlineStatus()
  const holding = useHoldingText()
  const lookup = useQuery({ ...catalogLookupQuery(brand ?? '', model ?? ''), enabled: online && !!brand && !!model })
  const page = lookup.data?.page
  const stats = useQuery({ ...ownershipStatsQuery(page?.make, page?.model), enabled: online && !!page })
  const all = allAgesBand(stats.data?.model)
  if (!stats.data || !all || !bandHasData(all)) return null

  const locale = toIntlLocale(i18n.language)
  return (
    <p className="pb-1.5 text-right text-xs text-[var(--color-muted)]">
      {t('ownership.line', {
        period: holding(all.medianDays),
        tenures: all.tenures.toLocaleString(locale),
        date: stats.data.asOf ? formatAsOf(stats.data.asOf, locale) : '-'
      })}
    </p>
  )
}
