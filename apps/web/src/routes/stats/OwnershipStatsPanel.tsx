import type { ReactNode } from 'react'
import { catalogPath } from '@carplates/shared'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { allAgesBand, bandHasData, flipShare, formatAsOf } from '@/components/ownership/helpers'
import OwnershipTable from '@/components/ownership/OwnershipTable'
import { useHoldingText } from '@/components/ownership/use-holding-text'
import Card from '@/components/ui/Card'
import { toIntlLocale } from '@/lib/intl'
import { ownershipStatsQuery } from '@/lib/queries'

/**
 * "Ownership" tab of /stats: how long one owner keeps a car, for every model together by age at purchase and for the models
 * with the most finished tenures. Online-only; renders nothing before the rollup is built (`db:refresh-ownership-stats`).
 */
export default function OwnershipStatsPanel(): ReactNode {
  const { t, i18n } = useTranslation()
  const holding = useHoldingText()
  const query = useQuery(ownershipStatsQuery())
  const data = query.data
  const all = allAgesBand(data?.overall)
  if (!data || !all || !bandHasData(all)) return null

  const locale = toIntlLocale(i18n.language)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">{t('ownership.stats.title')}</h2>
      <p className="mb-3 text-base">
        {t('ownership.stats.summary', {
          period: holding(all.medianDays),
          tenures: all.tenures.toLocaleString(locale),
          date: data.asOf ? formatAsOf(data.asOf, locale) : '-'
        })}
      </p>
      <OwnershipTable bands={data.overall} />

      {data.top.length > 0 && (
        <section className="mt-5">
          <h3 className="mb-2 text-base font-semibold">{t('ownership.stats.top')}</h3>
          <ol className="space-y-1 text-sm">
            {data.top.map(m => (
              <li key={`${m.make}/${m.model}`} className="flex items-baseline gap-2">
                <Link
                  to={catalogPath(m.make, m.model)}
                  className="min-w-0 flex-1 truncate text-[var(--color-primary)] underline"
                >
                  {m.makeName} {m.modelName}
                </Link>
                <span className="font-medium whitespace-nowrap tabular-nums">{holding(m.band.medianDays)}</span>
                <span className="w-24 text-right text-xs whitespace-nowrap text-[var(--color-muted)] tabular-nums">
                  {t('ownership.stats.oneYear', { share: percent.format(flipShare(m.band)) })}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <p className="mt-3 text-xs text-[var(--color-muted)]">{t('ownership.note')}</p>
    </Card>
  )
}
