import { OWNERSHIP_MIN_TENURES, hasEnoughData } from '@carplates/shared'
import type { OwnershipBand } from '@carplates/shared'

/** Holding times under this many months read in months, longer ones in years. */
const MONTHS_UNTIL_YEARS = 24
const DAYS_PER_MONTH = 30.44
const DAYS_PER_YEAR = 365.25

export type HoldingPeriod = { unit: 'months'; value: number } | { unit: 'years'; value: number }

/** A number of days as whole months (under two years) or years with one decimal. */
export function holdingPeriod(days: number): HoldingPeriod {
  const months = days / DAYS_PER_MONTH
  if (months < MONTHS_UNTIL_YEARS) return { unit: 'months', value: Math.max(1, Math.round(months)) }
  return { unit: 'years', value: Math.round((days / DAYS_PER_YEAR) * 10) / 10 }
}

/** Whether a band has enough finished tenures to show numbers (below it the UI says "not enough data"). */
export const bandHasData = (band: Pick<OwnershipBand, 'tenures'>): boolean =>
  hasEnoughData(band.tenures, OWNERSHIP_MIN_TENURES)

/** Share of tenures that lasted at most a year, 0 to 1. */
export const flipShare = (band: Pick<OwnershipBand, 'tenures' | 'flip1y'>): number =>
  band.tenures > 0 ? band.flip1y / band.tenures : 0

/** The band that covers every age at purchase, or undefined. */
export const allAgesBand = (bands: readonly OwnershipBand[] | null | undefined): OwnershipBand | undefined =>
  bands?.find(b => b.band === 'all')

/** `ownership.band.<suffix>` key suffix of a band id ('0-3' -> 'b0'). */
export function bandKey(band: OwnershipBand['band']): string {
  switch (band) {
    case 'all':
      return 'all'
    case '0-3':
      return 'b0'
    case '4-7':
      return 'b4'
    case '8-12':
      return 'b8'
    case '13+':
      return 'b13'
  }
}

/** "13 December 2026" in the page locale from an ISO date; the raw text when it does not parse. */
export function formatAsOf(iso: string, locale: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}
