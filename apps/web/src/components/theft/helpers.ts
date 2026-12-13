import { theftPer10k } from '@carplates/shared'
import type { TheftCell } from '@carplates/shared'

/** Cases per 10 000 registered cars as text ("12.4"); "-" without a fleet. */
export function formatPer10k(cell: TheftCell, locale: string): string {
  const rate = theftPer10k(cell)
  return rate == null ? '-' : new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(rate)
}

/** The ratio to the average as "2.4"; one decimal under 10, none above. */
export function formatRatio(ratio: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: ratio < 10 ? 1 : 0 }).format(ratio)
}

/** ISO date as "13 December 2026" in the page language (the raw string when it does not parse). */
export function formatDay(iso: string, locale: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}
