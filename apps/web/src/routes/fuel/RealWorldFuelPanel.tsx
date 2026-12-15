import { useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import BarList from '@/components/charts/BarList'
import InfoPopover from '@/components/InfoPopover'
import { decimal, formatGap, groupLabel, yearRange } from '@/components/RealWorldFuel.helpers'
import Card from '@/components/ui/Card'
import { toIntlLocale } from '@/lib/intl'
import { fuelRealOverviewQuery } from '@/lib/queries'

const BRANDS_SHOWN = 10

/**
 * Real use vs the label (EU OBFCM, cars first registered 2021-2023): the gap by fuel and powertrain, by brand, and the share of
 * driving plug-in hybrids really do on electricity. Renders nothing before the OBFCM table is loaded.
 */
export default function RealWorldFuelPanel(): ReactNode {
  const { t, i18n } = useTranslation()
  const [allBrands, setAllBrands] = useState(false)
  const { data } = useQuery(fuelRealOverviewQuery())
  if (!data || data.groups.length === 0) return null

  const locale = toIntlLocale(i18n.language)
  const number = new Intl.NumberFormat(locale)
  const range = yearRange(data.yearFrom, data.yearTo)
  const gapText = (pct: number): string => `${formatGap(pct)} %`

  const groups = data.groups
    .filter(g => g.gapPctP50 != null)
    .map(g => ({
      key: `${g.fuelCategory}|${g.powertrain}`,
      label: groupLabel(t, g.fuelCategory, g.powertrain),
      value: Math.max(0, g.gapPctP50 ?? 0),
      color: 'var(--age-3)',
      display: (
        <>
          {gapText(g.gapPctP50 ?? 0)}{' '}
          <span className="block text-xs font-normal text-[var(--color-muted)]">
            {t('fuel.rw.cars', { count: number.format(g.n) })}
          </span>
        </>
      )
    }))

  const brandRows = allBrands ? data.brands : data.brands.slice(0, BRANDS_SHOWN)
  const brands = brandRows.map(b => ({
    key: b.make,
    label: b.make,
    value: Math.max(0, b.gapPctP50 ?? 0),
    color: 'var(--age-4)',
    display: (
      <>
        {gapText(b.gapPctP50 ?? 0)}{' '}
        <span className="block text-xs font-normal text-[var(--color-muted)]">
          {b.rwL100P50 != null && b.officialL100P50 != null
            ? t('fuel.rw.realVsLabel', {
                real: decimal(b.rwL100P50, locale),
                label: decimal(b.officialL100P50, locale)
              })
            : ''}
        </span>
      </>
    )
  }))

  const phev = data.phev.models.filter(m => m.edsPctP50 != null)
  const phevItems = phev.map(m => ({
    key: `${m.make}|${m.model}|${m.fuelCategory}`,
    label: `${m.make} ${m.model}`,
    value: m.edsPctP50 ?? 0,
    color: 'var(--age-1)',
    display: (
      <>
        {Math.round(m.edsPctP50 ?? 0)} %{' '}
        <span className="block text-xs font-normal text-[var(--color-muted)]">
          {m.rwL100P50 != null ? `${decimal(m.rwL100P50, locale)} ${t('co2.unitL100')}` : ''}
          {m.rwKwh100P50 != null ? ` + ${decimal(m.rwKwh100P50, locale)} ${t('co2.unitKwh100')}` : ''}
        </span>
      </>
    )
  }))

  return (
    <Card className="mb-6">
      <div className="mb-1 flex items-center gap-1.5">
        <h2 className="text-lg font-semibold">{t('fuel.rw.title')}</h2>
        <InfoPopover label={t('fuel.rw.title')} title={t('fuel.rw.title')}>
          <div className="space-y-2 text-sm">
            <p>{t('fuelReal.info')}</p>
            <p className="text-[var(--color-muted)]">{t('fuelReal.infoRange', { range })}</p>
            <p className="text-[var(--color-muted)]">{t('fuelReal.infoWeighted')}</p>
            <p className="text-[var(--color-muted)]">{t('fuelReal.infoPhev')}</p>
            <p className="text-[var(--color-muted)]">{t('fuelReal.infoCredit')}</p>
          </div>
        </InfoPopover>
      </div>
      <p className="mb-3 text-xs text-[var(--color-muted)]">
        {t('fuel.rw.intro', { range, n: number.format(data.vehicles) })}
      </p>

      {groups.length > 0 && (
        <>
          <h3 className="mb-2 text-sm font-semibold">{t('fuel.rw.groups')}</h3>
          <BarList items={groups} labelClassName="w-32 sm:w-44" valueClassName="w-28" barClassName="h-5" />
        </>
      )}

      {brands.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 text-sm font-semibold">{t('fuel.rw.brands')}</h3>
          <BarList
            items={brands}
            labelClassName="w-24 sm:w-40"
            valueClassName="w-40 whitespace-nowrap sm:w-44"
            barClassName="h-5"
          />
          {data.brands.length > BRANDS_SHOWN && (
            <button
              type="button"
              onClick={() => setAllBrands(v => !v)}
              aria-expanded={allBrands}
              className="mt-2 text-xs text-[var(--color-primary)] hover:underline"
            >
              {allBrands ? t('fuel.rw.brandsLess') : t('fuel.rw.brandsAll', { count: data.brands.length })}
            </button>
          )}
          <p className="mt-1 text-xs text-[var(--color-muted)]">{t('fuel.rw.brandsNote')}</p>
        </>
      )}

      {phevItems.length > 0 && (
        <>
          <h3 className="mt-4 mb-1 text-sm font-semibold">{t('fuel.rw.phev')}</h3>
          {data.phev.electricShare != null && (
            <p className="mb-2 text-sm">{t('fuel.rw.phevAll', { pct: Math.round(data.phev.electricShare) })}</p>
          )}
          <BarList items={phevItems} labelClassName="w-32 sm:w-44 truncate" valueClassName="w-36" barClassName="h-5" />
          <p className="mt-1 text-xs text-[var(--color-muted)]">{t('fuel.rw.phevNote')}</p>
        </>
      )}
    </Card>
  )
}
