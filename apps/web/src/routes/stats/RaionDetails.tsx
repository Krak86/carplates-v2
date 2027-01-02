import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { RaionStats } from '@carplates/shared'

import { toIntlLocale } from '@/lib/intl'
import { localizeRegion } from '@/lib/region-label'
import { regionOfOblast } from '@/routes/alarms/geo-match'
import { percent } from '@/routes/stats/StatsMap.helpers'

type Props = {
  oblast: string
  raion: string
  /** Undefined when the rollup has nothing for the raion. */
  stats: RaionStats | undefined
  hazardYear: number | null
}

type Line = { label: string; n: number }

/** One raion: fleet, top models, fuel split, road hazard sections and auction lots. */
export default function RaionDetails({ oblast, raion, stats, hazardYear }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.language)
  const numberFormat = new Intl.NumberFormat(locale)
  const region = regionOfOblast(oblast)
  const fleet = stats?.fleet ?? 0

  const list = (title: string, lines: Line[]): ReactNode => (
    <div>
      <h3 className="mb-1 text-sm font-medium">{title}</h3>
      {lines.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">{t('stats.raions.hidden')}</p>
      ) : (
        <ul className="text-sm">
          {lines.map(line => (
            <li key={line.label} className="flex justify-between gap-3 border-b border-[var(--color-border)] py-1">
              <span className="min-w-0 break-words">{line.label}</span>
              <span className="whitespace-nowrap tabular-nums">
                {numberFormat.format(line.n)}{' '}
                <span className="text-[var(--color-muted)]">{percent(line.n, fleet, locale)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )

  const count = (label: string, n: number): ReactNode => (
    <div className="rounded-md border border-[var(--color-border)] p-2">
      <dt className="text-xs text-[var(--color-muted)]">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{numberFormat.format(n)}</dd>
    </div>
  )

  return (
    <section className="mt-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
      <h2 className="font-semibold">
        {raion}
        <span className="ml-2 text-sm font-normal text-[var(--color-muted)]">
          {localizeRegion(region, i18n.language) ?? region}
        </span>
      </h2>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {count(t('stats.raions.fleet'), fleet)}
        {hazardYear !== null && count(t('stats.raions.hazards', { year: hazardYear }), stats?.hazards ?? 0)}
        {hazardYear !== null &&
          count(t('stats.raions.concentrations', { year: hazardYear }), stats?.concentrations ?? 0)}
        {count(t('stats.raions.auctions'), stats?.auctions ?? 0)}
      </dl>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {list(
          t('stats.raions.models'),
          (stats?.models ?? []).map(m => ({ label: m.value, n: m.n }))
        )}
        {list(
          t('stats.raions.fuels'),
          (stats?.fuels ?? []).map(f => ({ label: t(`stats.map.fuel.${f.value}`), n: f.n }))
        )}
      </div>
    </section>
  )
}
