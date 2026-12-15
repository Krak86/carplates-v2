import type { ReactNode } from 'react'
import type { FiOverview, OriginStatsResponse, PowertrainStatsResponse } from '@carplates/shared'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import InfoPopover from '@/components/InfoPopover'
import Card from '@/components/ui/Card'
import { toIntlLocale } from '@/lib/intl'
import { fiOverviewQuery, originStatsQuery, powertrainStatsQuery } from '@/lib/queries'
import { ageBars } from '@/routes/stats/AgeStatsPanel.helpers'
import { fiFuelShares, ukFuelShares } from '@/routes/stats/FinlandFleetPanel.helpers'

type PairRow = { key: string; label: string; ua: number; fi: number }

const UA_COLOR = 'var(--color-primary)'
const FI_COLOR = 'var(--age-3)'

/** One row of paired bars: Ukraine on top, Finland below, both as shares of their own fleet. */
function PairBars({ rows, percent }: { rows: readonly PairRow[]; percent: Intl.NumberFormat }): ReactNode {
  const biggest = rows.reduce((m, r) => Math.max(m, r.ua, r.fi), 0)
  const width = (v: number): string => `${biggest > 0 ? (v / biggest) * 100 : 0}%`
  return (
    <ol className="space-y-2.5 text-sm">
      {rows.map(r => (
        <li key={r.key} className="flex items-center gap-3">
          <span className="w-24 shrink-0 sm:w-28">{r.label}</span>
          <div className="min-w-0 flex-1 space-y-1" aria-hidden>
            <div className="h-2.5 rounded-sm" style={{ width: width(r.ua), backgroundColor: UA_COLOR }} />
            <div className="h-2.5 rounded-sm" style={{ width: width(r.fi), backgroundColor: FI_COLOR }} />
          </div>
          <span className="w-24 shrink-0 text-right text-xs tabular-nums">
            <span className="block">{percent.format(r.ua)}</span>
            <span className="block text-[var(--color-muted)]">{percent.format(r.fi)}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

function Legend(): ReactNode {
  const { t } = useTranslation()
  return (
    <ul className="mb-3 flex flex-wrap gap-3 text-xs">
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ backgroundColor: UA_COLOR }} />
        {t('stats.fi.ua')}
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ backgroundColor: FI_COLOR }} />
        {t('stats.fi.fi')}
      </li>
    </ul>
  )
}

function rowsFor(
  fi: FiOverview,
  origin: OriginStatsResponse,
  powertrains: PowertrainStatsResponse | undefined,
  label: (key: string) => string,
  fuelLabel: (key: string) => string
): { age: PairRow[]; fuel: PairRow[] } {
  const ua = origin.byMakeYear ? ageBars(origin.byMakeYear, new Date().getFullYear()).bars : []
  const age = fi.ageBuckets.map((b, i) => ({
    key: b.key,
    label: label(b.key),
    ua: ua[i]?.share ?? 0,
    fi: fi.cars > 0 ? b.n / fi.cars : 0
  }))
  const finnish = fiFuelShares(fi.fuels)
  const ukrainian = powertrains ? ukFuelShares(powertrains.classes) : null
  const fuel = ukrainian
    ? finnish.map(f => ({ key: f.key, label: fuelLabel(f.key), ua: ukrainian[f.key] ?? 0, fi: f.share }))
    : []
  return { age, fuel }
}

/**
 * Finland vs Ukraine: the age of the passenger-car fleet and the fuel mix side by side, each as shares of its own fleet. The Finnish
 * side is the Traficom register (groups of at least 3 cars, 2026-09-30), so it is context, not a like-for-like census.
 */
export default function FinlandFleetPanel(): ReactNode {
  const { t, i18n } = useTranslation()
  const fi = useQuery(fiOverviewQuery())
  const origin = useQuery(originStatsQuery())
  const powertrains = useQuery(powertrainStatsQuery())
  if (!fi.data || fi.data.cars === 0 || !origin.data) return null

  const percent = new Intl.NumberFormat(toIntlLocale(i18n.language), { style: 'percent', maximumFractionDigits: 0 })
  const { age, fuel } = rowsFor(
    fi.data,
    origin.data,
    powertrains.data,
    key => t(`stats.age.bucket.${key}`),
    key => t(`stats.fi.fuel.${key}`)
  )
  if (age.length === 0) return null

  return (
    <Card className="mb-6">
      <div className="mb-1 flex items-center gap-1.5">
        <h2 className="text-lg font-semibold">{t('stats.fi.title')}</h2>
        <InfoPopover label={t('stats.fi.title')} title={t('stats.fi.title')}>
          <div className="space-y-2 text-sm">
            <p>{t('stats.fi.info')}</p>
            <p className="text-[var(--color-muted)]">{t('stats.fi.infoGroups')}</p>
            <p className="text-[var(--color-muted)]">{t('fi.infoCredit')}</p>
          </div>
        </InfoPopover>
      </div>
      <p className="mb-3 text-xs text-[var(--color-muted)]">
        {t('stats.fi.subtitle', {
          cars: new Intl.NumberFormat(toIntlLocale(i18n.language)).format(fi.data.cars),
          date: fi.data.sourceDate
        })}
      </p>
      <Legend />
      <h3 className="mb-2 text-sm font-semibold">{t('stats.fi.age')}</h3>
      <PairBars rows={age} percent={percent} />
      {fuel.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 text-sm font-semibold">{t('stats.fi.fuelTitle')}</h3>
          <PairBars rows={fuel} percent={percent} />
        </>
      )}
    </Card>
  )
}
