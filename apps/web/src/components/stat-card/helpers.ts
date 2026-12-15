import type { FiMatch, FuelRealWorld } from '@carplates/shared'

import type { Translate } from '@/lib/translate'

/** What a stat card says: drawn by `draw.ts`, built here so it can be tested without a canvas. */
export type StatCardSpec = {
  kind: 'fuel' | 'km'
  /** Small heading ("Real vs label"). */
  title: string
  /** The car ("Skoda Octavia"). */
  name: string
  /** The one big figure ("7,8"), its unit and an optional pill ("+18 % vs official"). */
  big: string
  unit: string
  pill: string | null
  lines: string[]
  /** Data credit, drawn small above the site name. */
  source: string
}

const fmt = (v: number, locale: string, digits: number): string =>
  v.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })

const signed = (v: number): string => `${v > 0 ? '+' : ''}${v}`

/** Kilometres are medians of inspection readings: round to the nearest 100 so the card does not claim precision. */
export const roundHundreds = (km: number): number => Math.round(km / 100) * 100

/**
 * "Real vs label": the measured l/100 km (kWh/100 km for a PHEV, which has no gap) against the official figure.
 * Null without a liquid or electric figure, or for a sample the block itself calls small (a card is shared, so no rough guesses).
 */
export function realVsLabelSpec(rw: FuelRealWorld, name: string, locale: string, t: Translate): StatCardSpec | null {
  if (rw.small) return null
  const phev = rw.powertrain === 'phev'
  const real = phev ? rw.rwKwh100P50 : rw.rwL100P50
  if (real == null) return null
  const lines: string[] = []
  if (rw.officialL100P50 != null) lines.push(t('statCard.fuel.official', { v: fmt(rw.officialL100P50, locale, 1) }))
  if (phev && rw.edsPctP50 != null) lines.push(t('fuelReal.electricShare', { pct: Math.round(rw.edsPctP50) }))
  lines.push(t('fuelReal.cars', { n: rw.n.toLocaleString(locale) }))
  const gap = !phev && rw.gapPctP50 != null ? Math.round(rw.gapPctP50) : null
  return {
    kind: 'fuel',
    title: t('statCard.fuel.title'),
    name,
    big: fmt(real, locale, 1),
    unit: t(phev ? 'co2.unitKwh100' : 'co2.unitL100'),
    pill: gap == null ? null : t('fuelReal.gap', { pct: signed(gap) }),
    lines,
    source: t('statCard.fuel.source', { range: `${rw.yearFrom}-${rw.yearTo}` })
  }
}

/**
 * "Typical km": the median odometer reading at the last inspection in Finland, and per year of age. Null without a reliable
 * median or for a car under a year old (nothing to divide by).
 */
export function typicalKmSpec(match: FiMatch, locale: string, t: Translate): StatCardSpec | null {
  const p50 = match.mileage?.p50
  const age = match.sourceYear - match.year
  if (p50 == null || age < 1 || match.small) return null
  const km = (v: number): string => roundHundreds(v).toLocaleString(locale)
  const lines = [t('statCard.km.total', { km: km(p50), age })]
  const { p25, p75 } = match.mileage ?? {}
  if (p25 != null && p75 != null) lines.push(t('fi.middleHalf', { lo: km(p25), hi: km(p75) }))
  lines.push(t('statCard.km.note'))
  return {
    kind: 'km',
    title: t('statCard.km.title'),
    name: `${match.makeName} ${match.modelName}`,
    big: km(p50 / age),
    unit: t('statCard.km.unit'),
    pill: null,
    lines,
    source: t('statCard.km.source')
  }
}

export const statCardFileName = (spec: StatCardSpec): string =>
  `carsua-${spec.kind === 'fuel' ? 'real-vs-label' : 'typical-km'}-${spec.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.png`
