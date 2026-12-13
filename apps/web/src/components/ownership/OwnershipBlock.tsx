import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { allAgesBand, bandHasData, formatAsOf } from '@/components/ownership/helpers'
import OwnershipTable from '@/components/ownership/OwnershipTable'
import { useHoldingText } from '@/components/ownership/use-holding-text'
import Card from '@/components/ui/Card'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { toIntlLocale } from '@/lib/intl'
import { ownershipStatsQuery } from '@/lib/queries'

type Props = {
  /** Catalog slugs of the model page. */
  make: string
  model: string
}

/**
 * "How long an owner keeps this model" block of `/cars/:make/:model`: median holding time per age band at purchase from the
 * registry's owner starts (`/api/stats/ownership`). Online-only; renders nothing offline, while loading, on an error, or when
 * the model has no band with enough tenures (a thin model shows no card rather than a "not enough data" one).
 */
export default function OwnershipBlock({ make, model }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const online = useOnlineStatus()
  const holding = useHoldingText()
  const query = useQuery({ ...ownershipStatsQuery(make, model), enabled: online })
  const bands = query.data?.model ?? []
  const all = allAgesBand(bands)
  if (!query.data || !all || !bandHasData(all)) return null

  const asOf = query.data.asOf
  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">{t('ownership.title')}</h2>
      <p className="mb-3 text-base">
        {t('ownership.summary', {
          period: holding(all.medianDays),
          tenures: all.tenures.toLocaleString(toIntlLocale(i18n.language)),
          date: asOf ? formatAsOf(asOf, toIntlLocale(i18n.language)) : '-'
        })}
      </p>
      <OwnershipTable bands={bands} />
      <p className="mt-2 text-xs text-[var(--color-muted)]">{t('ownership.note')}</p>
    </Card>
  )
}
