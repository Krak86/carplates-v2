import type { FiStatsResponse, FuelEconomyWithRealResponse } from '@carplates/shared'

import { ageOf, countYears, roundKm } from '@/components/FiMileage.helpers'
import {
  decimal,
  formatGap,
  groupLabel,
  isPhev,
  readFuelCostInputs,
  totalYearlyCost,
  yearRange
} from '@/components/RealWorldFuel.helpers'
import type { ExportKeyValueSection, ExportSection, Translate } from '@/lib/export-report'

export type ExportOpenDataInput = {
  /** The same `/api/fuel` answer as `fuel`, read for its optional OBFCM `realWorld` block. */
  fuel: FuelEconomyWithRealResponse | null
  /** Traficom (Finnish register) mileage, counts and shares of the model; absent/null = no match. */
  fiStats?: FiStatsResponse | null
}

type Row = { label: string; value: string }

const SHARE_LIMIT = 5
const MIN_SHARE = 0.02

const localeOf = (lang: string): string => (lang === 'ua' ? 'uk' : lang)

/** Mirrors the "Real-world consumption" block (EU OBFCM) and its yearly cost at the visitor's own saved prices. */
export function buildRealWorldSection(
  input: ExportOpenDataInput,
  t: Translate,
  lang: string
): ExportKeyValueSection | null {
  const rw = input.fuel?.realWorld
  if (!rw) return null
  const phev = isPhev(rw)
  if (rw.rwL100P50 == null && !(phev && rw.rwKwh100P50 != null)) return null
  const locale = localeOf(lang)
  const range = yearRange(rw.yearFrom, rw.yearTo)
  const rows: Row[] = [
    { label: t('field.fuel'), value: groupLabel(t, rw.fuelCategory, rw.powertrain) },
    {
      label: t('fuelReal.title'),
      value: t(rw.scope === 'model' ? 'fuelReal.scopeModel' : 'fuelReal.scopeYear', { range })
    },
    {
      label: t('fuelReal.colCars'),
      value:
        t('fuelReal.cars', { n: rw.n.toLocaleString(locale) }) +
        (rw.small ? ` ⚠️ ${t('fuelReal.small', { n: rw.n })}` : '')
    }
  ]
  if (rw.rwL100P50 != null) rows.push({ label: t('co2.unitL100'), value: decimal(rw.rwL100P50, locale) })
  if (rw.rwL100P25 != null && rw.rwL100P75 != null && !phev) {
    rows.push({
      label: t('fuelReal.colReal'),
      value: t('fuelReal.range', { lo: decimal(rw.rwL100P25, locale), hi: decimal(rw.rwL100P75, locale) })
    })
  }
  if (phev && rw.rwKwh100P50 != null) rows.push({ label: t('co2.unitKwh100'), value: decimal(rw.rwKwh100P50, locale) })
  if (rw.rwCo2P50 != null) rows.push({ label: t('co2.unitGKm'), value: String(Math.round(rw.rwCo2P50)) })
  if (rw.officialL100P50 != null) {
    rows.push({
      label: t('fuelReal.colOfficial'),
      value: t(phev ? 'fuelReal.officialPhev' : 'fuelReal.official', { v: decimal(rw.officialL100P50, locale) })
    })
  }
  if (!phev && rw.gapPctP50 != null) {
    rows.push({ label: t('fuelReal.colGap'), value: t('fuelReal.gap', { pct: formatGap(rw.gapPctP50) }) })
  }
  if (phev && rw.edsPctP50 != null) {
    rows.push({ label: t('fuelReal.electricShare', { pct: Math.round(rw.edsPctP50) }), value: '-' })
  }
  const cost = totalYearlyCost(rw, readFuelCostInputs())
  if (cost != null) {
    rows.push({
      label: t('fuelReal.cost.title'),
      value: t('fuelReal.cost.result', { sum: Math.round(cost).toLocaleString(locale) })
    })
  }
  if (rw.scope === 'model') rows.push({ label: t('fuelReal.weighted'), value: '-' })
  rows.push({ label: t('export.source'), value: t('fuelReal.infoCredit') })
  return { type: 'kv', id: 'real-fuel', title: t('fuelReal.title'), rows }
}

/** Mirrors the "Typical mileage (Finland)" block: last-inspection odometer, per-year table of cars still registered, colours and bodies. */
export function buildFiMileageSections(input: ExportOpenDataInput, t: Translate, lang: string): ExportSection[] {
  const match = input.fiStats?.match
  if (!match) return []
  const locale = localeOf(lang)
  const km = (v: number): string => roundKm(v).toLocaleString(locale)
  const name = `${match.makeName} ${match.modelName}`
  const mileage = match.mileage

  const rows: Row[] = [
    {
      label: t('export.catalogModel'),
      value: t('fi.scope', {
        name,
        year: match.year,
        age: ageOf(match.year, match.sourceYear),
        n: match.n.toLocaleString(locale)
      })
    }
  ]
  if (match.small) rows.push({ label: t('fi.small', { n: match.n }), value: '⚠️' })
  if (!match.exactYear) rows.push({ label: t('fi.nearYear', { year: match.year }), value: '-' })
  if (mileage?.p50 != null) {
    rows.push({ label: t('fi.atLastInspection'), value: `${km(mileage.p50)} ${t('fi.unitKm')}` })
    if (mileage.p25 != null && mileage.p75 != null) {
      rows.push({ label: t('fi.middleHalf', { lo: km(mileage.p25), hi: km(mileage.p75) }), value: '-' })
    }
  } else {
    rows.push({ label: t('fi.noKm'), value: '-' })
  }
  rows.push({ label: t('fi.notCurrent'), value: '-' })

  const shareRow = (
    label: string,
    list: readonly { key: string; share: number }[] | null | undefined,
    nameOf: (k: string) => string | null
  ): void => {
    const shown = (list ?? []).filter(i => i.share >= MIN_SHARE).slice(0, SHARE_LIMIT)
    if (shown.length === 0) return
    rows.push({ label, value: shown.map(i => `${nameOf(i.key) ?? i.key} ${Math.round(i.share * 100)} %`).join(', ') })
  }
  shareRow(t('fi.colour'), match.colours, k => t(`fi.colour.${k}`, { defaultValue: '' }) || null)
  shareRow(t('fi.body'), match.bodyTypes, k => t(`fi.body.${k}`, { defaultValue: '' }) || null)
  rows.push({ label: t('export.source'), value: t('fi.infoCredit') })

  const sections: ExportSection[] = [{ type: 'kv', id: 'fi-mileage', title: t('fi.title'), rows }]

  const years = countYears(match.byYear)
  if (years.length >= 2) {
    sections.push({
      type: 'table',
      id: 'fi-by-year',
      title: t('fi.chartCount'),
      note: `${t('fi.chartKmNote')} ${t('fi.chartCountNote')}`,
      columns: [t('field.year'), t('export.age'), t('fi.chartCount'), t('fi.chartKm')],
      rows: years.map(y => [
        String(y.year),
        String(ageOf(y.year, match.sourceYear)),
        y.n.toLocaleString(locale),
        y.kmReliable === true && y.km?.p50 != null ? `${km(y.km.p50)} ${t('fi.unitKm')}` : '-'
      ])
    })
  }
  return sections
}
