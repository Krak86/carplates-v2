import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { formatAsOf } from '@/components/ownership/helpers'
import Card from '@/components/ui/Card'
import { toIntlLocale } from '@/lib/intl'
import { vinFlagTotalsQuery } from '@/lib/queries'

/**
 * VIN consistency totals on /stats: per flag, how many registered cars carry it out of those the rule could be applied to.
 * Counts only (no list of VINs), no verdict. Online-only; renders nothing before the rollup is built (`db:refresh-vin-flags`).
 */
export default function VinFlagsStatsPanel(): ReactNode {
  const { t, i18n } = useTranslation()
  const query = useQuery(vinFlagTotalsQuery())
  const data = query.data
  const totals = data?.totals.filter(r => r.checked > 0) ?? []
  if (!data || totals.length === 0) return null

  const locale = toIntlLocale(i18n.language)
  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">{t('vinFlags.stats.title')}</h2>
      <p className="mb-3 text-sm text-[var(--color-muted)]">
        {t('vinFlags.stats.summary', { date: data.asOf ? formatAsOf(data.asOf, locale) : '-' })}
      </p>
      <ul className="space-y-2">
        {totals.map(r => (
          <li key={r.flag} className="text-sm">
            <span className="font-medium">{t(`vinFlags.${r.flag}`)}</span>
            <span className="block text-[var(--color-muted)]">
              {t('vinFlags.stats.row', {
                flagged: r.flagged.toLocaleString(locale),
                checked: r.checked.toLocaleString(locale)
              })}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
