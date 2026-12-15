import type { ReactNode } from 'react'
import type { FuelRealWorld } from '@carplates/shared'
import { useTranslation } from 'react-i18next'

import FuelCostCalculator from '@/components/FuelCostCalculator'
import InfoPopover from '@/components/InfoPopover'
import { formatGap, isPhev, yearRange } from '@/components/RealWorldFuel.helpers'
import { realVsLabelSpec } from '@/components/stat-card/helpers'
import StatCardButton from '@/components/stat-card/StatCardButton'

type Props = {
  realWorld: FuelRealWorld
  /** The car ("Skoda Octavia"): the "Save as image" card needs it, without it there is no card. */ name?: string
}

const fmt = (v: number, locale: string, digits = 1): string =>
  v.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })

/**
 * Real-world consumption from the EU OBFCM data (cars registered 2021-2023): the measured l/100 km (kWh/100 km for a PHEV)
 * next to the official figure, plus the yearly cost calculator. A model-level roll-up says so and says it is a weighted mean.
 */
export default function RealWorldFuel({ realWorld: rw, name }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'ua' ? 'uk' : i18n.language
  const phev = isPhev(rw)
  const range = yearRange(rw.yearFrom, rw.yearTo)
  const hasLiquid = rw.rwL100P50 != null
  const hasPower = phev && rw.rwKwh100P50 != null
  if (!hasLiquid && !hasPower) return null

  const gap = !phev && rw.gapPctP50 != null ? Math.round(rw.gapPctP50) : null
  const lo = rw.rwL100P25
  const hi = rw.rwL100P75
  const hasSpread = lo != null && hi != null && !phev

  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5 text-xs text-[var(--color-muted)]">
          <p className="text-sm font-medium text-[var(--color-fg)]">{t('fuelReal.title')}</p>
          <p>{t(rw.scope === 'model' ? 'fuelReal.scopeModel' : 'fuelReal.scopeYear', { range })}</p>
          <p>{t('fuelReal.cars', { n: rw.n.toLocaleString(locale) })}</p>
          {rw.small && <p>⚠️ {t('fuelReal.small', { n: rw.n })}</p>}
        </div>
        <InfoPopover label={t('fuelReal.title')} title={t('fuelReal.title')}>
          <div className="space-y-2 text-sm">
            <p>{t('fuelReal.info')}</p>
            <p className="text-[var(--color-muted)]">{t('fuelReal.infoRange', { range })}</p>
            {rw.scope === 'model' && <p className="text-[var(--color-muted)]">{t('fuelReal.infoWeighted')}</p>}
            {phev && <p className="text-[var(--color-muted)]">{t('fuelReal.infoPhev')}</p>}
            {rw.small && <p className="text-[var(--color-muted)]">⚠️ {t('fuelReal.infoSmall', { n: rw.n })}</p>}
            <p className="text-[var(--color-muted)]">{t('fuelReal.infoCredit')}</p>
          </div>
        </InfoPopover>
      </div>

      <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        {hasLiquid && (
          <span>
            <span className="text-xl font-bold">{fmt(rw.rwL100P50!, locale)}</span> {t('co2.unitL100')}
          </span>
        )}
        {hasPower && (
          <span>
            <span className="text-xl font-bold">{fmt(rw.rwKwh100P50!, locale)}</span> {t('co2.unitKwh100')}
          </span>
        )}
        {gap != null && (
          <span className="rounded-full border border-[var(--color-border)] px-2 py-0.5 text-xs font-medium">
            {t('fuelReal.gap', { pct: formatGap(gap) })}
          </span>
        )}
      </div>

      <div className="mt-1 space-y-0.5 text-xs text-[var(--color-muted)]">
        {hasSpread && <p>{t('fuelReal.range', { lo: fmt(lo, locale), hi: fmt(hi, locale) })}</p>}
        {rw.officialL100P50 != null && (
          <p>{t(phev ? 'fuelReal.officialPhev' : 'fuelReal.official', { v: fmt(rw.officialL100P50, locale) })}</p>
        )}
        {phev && rw.edsPctP50 != null && <p>{t('fuelReal.electricShare', { pct: Math.round(rw.edsPctP50) })}</p>}
        {rw.scope === 'model' && <p>{t('fuelReal.weighted')}</p>}
      </div>

      <StatCardButton spec={name ? realVsLabelSpec(rw, name, locale, t) : null} />
      <FuelCostCalculator realWorld={rw} />
    </div>
  )
}
