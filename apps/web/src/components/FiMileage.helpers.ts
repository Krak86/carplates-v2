import type { FiMatch, FiYear, RdwSpecs } from '@carplates/shared'

/** Age in years of a car first used in `year`, counted against the Traficom material's year. */
export const ageOf = (year: number, sourceYear: number): number => Math.max(0, sourceYear - year)

/** First-use years with a trustworthy odometer median (enough readings, old enough for an inspection), oldest first. */
export function mileageYears(byYear: readonly FiYear[] | null | undefined): FiYear[] {
  return (byYear ?? []).filter(y => y.kmReliable === true && y.km?.p50 != null)
}

/** Years with at least one car, oldest first. */
export const countYears = (byYear: readonly FiYear[] | null | undefined): FiYear[] =>
  (byYear ?? []).filter(y => y.n > 0)

/** Label every n-th column so a long axis stays readable. */
export const labelStep = (columns: number, maxLabels = 8): number => Math.max(1, Math.ceil(columns / maxLabels))

/** Round a km figure to the nearest 1,000 (these are medians of inspection readings, not precise values). */
export const roundKm = (km: number): number => Math.round(km / 1000) * 1000

const range = (v: number | null | undefined): { min: number; median: number; max: number } | null =>
  v == null ? null : { min: v, median: v, max: v }

/**
 * Traficom spec medians as an `RdwSpecs` object, so the Specs block can render them where RDW has no match. A single median
 * stands in for min/median/max (no spread row); everything RDW-only stays absent.
 */
export function fiMatchToRdwSpecs(match: FiMatch): RdwSpecs | null {
  const s = match.specs
  if (!s) return null
  const specs: RdwSpecs = {
    year: match.year,
    n: match.n,
    powerKw: range(s.powerKw),
    displacementCc: range(s.displacementCc),
    massKg: range(s.massKg),
    co2GKm: range(s.co2GKm),
    seats: range(s.seats),
    lengthCm: range(s.lengthCm),
    widthCm: range(s.widthCm),
    heightCm: range(s.heightCm)
  }
  const hasAny = [specs.powerKw, specs.displacementCc, specs.massKg, specs.co2GKm, specs.seats, specs.lengthCm].some(
    Boolean
  )
  return hasAny ? specs : null
}
