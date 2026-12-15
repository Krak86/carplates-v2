import { pickRdwYear } from './rdwMatch.js'
import { type ModelReferenceRow, type VdbMatch, matchVdbModelAcrossMakes } from './vdbMatch.js'
import { resolveFuelCategories } from './vehicleFuel.js'

/** Traficom (Finland) vehicle-statistics rows: groups below this many cars are dropped by the ingest. */
export const FI_MIN_N = 3

/** Below this many cars a make/model/year/fuel group is a "small sample" (same threshold as RDW specs). */
export const FI_MIN_DISPLAY_N = 10

/** Odometer percentiles (p25/p50/p75) need at least this many readings, else they are not stored. */
export const FI_MIN_KM_N = 30

/** Odometer sanity window: km at the last inspection, 0 < km <= this. The register has readings up to 1.28 billion. */
export const FI_MAX_KM = 1_000_000

/** One distinct Traficom model (years and fuels collapsed) - what the matcher runs over. `aliases` is always empty. */
export type FiReferenceRow = ModelReferenceRow & { make: string; model: string }

/**
 * The one matcher for Traficom: the VehiclesDB rules (`matchVdbModelAcrossMakes`) over the Finnish trade names.
 * Only passenger cars (`kind` `car`) are ingested, so a registry car matches `car` rows only. Null on a miss: hide, never guess.
 */
export function matchFiModel<T extends FiReferenceRow>(
  rows: readonly T[],
  mk: string,
  model: string
): VdbMatch<T> | null {
  return matchVdbModelAcrossMakes(rows, mk, model, ['car'])
}

/** True when the figures come from too few cars to be representative. */
export const isSmallFiSample = (n: number): boolean => n < FI_MIN_DISPLAY_N

/** Odometer readings are "km at the last inspection": a car younger than this many years has had none yet (or a tiny one), so it is no age data point. */
export const FI_KM_MIN_AGE = 4

/** True when a first-use year is old enough (against the year of the source material) for its odometer figure to mean "typical mileage at this age". */
export const isFiKmReliable = (firstUseYear: number, sourceYear: number): boolean =>
  sourceYear - firstUseYear >= FI_KM_MIN_AGE

/**
 * Traficom fuel classes (`fi_vehicle_stats.fuel`) the registry's free-text fuel points at. "Electric + a combustion fuel" cannot
 * tell a plug-in from a self-charging hybrid, so it wants both. Empty = the registry fuel is unknown (no preference).
 */
export function wantedFiFuels(fuel: string | null | undefined): string[] {
  const categories = resolveFuelCategories(fuel)
  if (categories.length === 0) return []
  const electric = categories.includes('electric')
  const rest = categories.filter(c => c !== 'electric')
  if (electric && rest.length > 0) return ['hev', 'phev']
  if (electric) return ['electric']
  return rest // petrol, diesel, gas, hydrogen are the same words in both
}

export type FiYearRow = { firstUseYear: number; fuel: string; n: number }

/**
 * From the rows of ONE matched model (all first-use years and fuels): the fuel class the car most likely is (the registry's fuel when
 * the model has it, else the best-sampled one) and that fuel's year rows, plus the row closest to the car's year (`pickRdwYear` rule:
 * within `MAX_YEAR_GAP`, well-sampled before thin, later before earlier). Null when no year is close: hide, never guess.
 */
export function selectFiRows<T extends FiYearRow>(
  rows: readonly T[],
  c: { year: number; fuel?: string | null }
): { fuel: string; rows: T[]; picked: T } | null {
  if (rows.length === 0) return null
  const wanted = wantedFiFuels(c.fuel)
  const wantedRows = rows.filter(r => wanted.includes(r.fuel))
  const pool = wantedRows.length > 0 ? wantedRows : rows
  const totals = new Map<string, number>()
  for (const r of pool) totals.set(r.fuel, (totals.get(r.fuel) ?? 0) + r.n)
  const fuel = [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0]
  const ofFuel = pool.filter(r => r.fuel === fuel).sort((a, b) => a.firstUseYear - b.firstUseYear)
  const picked = pickRdwYear(
    ofFuel.map(r => ({ year: r.firstUseYear, n: r.n, row: r })),
    c.year
  )
  return picked ? { fuel, rows: ofFuel, picked: picked.row } : null
}
