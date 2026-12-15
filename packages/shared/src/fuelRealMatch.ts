import { CAPACITY_TOLERANCE, MAX_YEAR_GAP, matchModelRows } from './fuelMatch.js'
import { resolveFuelCategories } from './vehicleFuel.js'

/** EU OBFCM (real-world fuel) groups below this many vehicles are dropped by the ingest. */
export const FUEL_REAL_MIN_N = 10

/** Below this many vehicles a figure is a "small sample" (same idea as RDW specs and Traficom). */
export const FUEL_REAL_SMALL_N = 30

/**
 * A vehicle's real-world vs official gap outside this window (per cent) is sensor noise (the raw data has p99 = +630 %), so the
 * ingest drops it before the percentiles. Fuel and CO2 stay.
 */
export const FUEL_REAL_GAP_MIN_PCT = -30
export const FUEL_REAL_GAP_MAX_PCT = 150

/** OBFCM only covers cars first registered in these years, so an older car is shown the model-level roll-up. */
export const FUEL_REAL_FIRST_YEAR = 2021
export const FUEL_REAL_LAST_YEAR = 2023

export const FUEL_REAL_POWERTRAINS = ['ice', 'hev', 'phev'] as const
export type FuelRealPowertrain = (typeof FUEL_REAL_POWERTRAINS)[number]

/** Combustion fuel of the group (an electric-only car has no OBFCM row). */
export const FUEL_REAL_CATEGORIES = ['petrol', 'diesel', 'other'] as const
export type FuelRealCategory = (typeof FUEL_REAL_CATEGORIES)[number]

/** The fields matching needs - structurally satisfied by `registry.fuel_real_world` rows. */
export type FuelRealRow = {
  modelKey: string
  modelYear: number
  fuelCategory: string
  powertrain: string
  n: number
  rwL100P25: number | null
  rwL100P50: number | null
  rwL100P75: number | null
  rwKwh100P50: number | null
  rwCo2P50: number | null
  officialL100P50: number | null
  officialCo2P50: number | null
  gapPctP25: number | null
  gapPctP50: number | null
  gapPctP75: number | null
  edsPctP50: number | null
  ccMedian: number | null
}

/** What a result card shows for one car. `scope` says whether the figures are for the car's own years or all years of the model. */
export type FuelRealEstimate = {
  scope: 'year' | 'model'
  /** First-registration years the figures cover (OBFCM: 2021-2023). */
  yearFrom: number
  yearTo: number
  fuelCategory: string
  powertrain: string
  n: number
  small: boolean
  rwL100P25: number | null
  rwL100P50: number | null
  rwL100P75: number | null
  rwKwh100P50: number | null
  rwCo2P50: number | null
  officialL100P50: number | null
  officialCo2P50: number | null
  gapPctP25: number | null
  gapPctP50: number | null
  gapPctP75: number | null
  edsPctP50: number | null
}

export type FuelRealCriteria = { year: number; fuel?: string | null; capacity?: number | null }

/** True when the figures come from too few vehicles to be representative. */
export const isSmallFuelRealSample = (n: number): boolean => n < FUEL_REAL_SMALL_N

/** A per-vehicle gap in the plausible window; anything else is noise and must not reach the percentiles. */
export const isPlausibleFuelRealGap = (gapPct: number): boolean =>
  Number.isFinite(gapPct) && gapPct >= FUEL_REAL_GAP_MIN_PCT && gapPct <= FUEL_REAL_GAP_MAX_PCT

/**
 * The registry says "ЕЛЕКТРО АБО БЕНЗИН" for a hybrid and cannot tell a plug-in from a self-charging one, so electric + a
 * combustion fuel wants hev and phev. A pure electric car has no OBFCM row.
 */
function wantedPowertrains(categories: readonly string[]): FuelRealPowertrain[] | null {
  if (categories.length === 0) return null
  const electric = categories.includes('electric')
  const combustion = categories.some(c => c !== 'electric')
  if (electric && combustion) return ['hev', 'phev']
  if (electric) return []
  return ['ice']
}

const preferred = <T>(rows: readonly T[], keep: (row: T) => boolean): T[] => {
  const kept = rows.filter(keep)
  return kept.length > 0 ? kept : [...rows]
}

/** n-weighted mean of the non-null values (a roll-up of medians is an approximation, labelled as such in the UI). */
function weighted(rows: readonly FuelRealRow[], pick: (r: FuelRealRow) => number | null): number | null {
  let sum = 0
  let weight = 0
  for (const r of rows) {
    const v = pick(r)
    if (v == null) continue
    sum += v * r.n
    weight += r.n
  }
  return weight === 0 ? null : Math.round((sum / weight) * 100) / 100
}

const closestYear = (rows: readonly FuelRealRow[], year: number): FuelRealRow[] => {
  const gap = (r: FuelRealRow): number => Math.abs(r.modelYear - year)
  const best = Math.min(...rows.map(gap))
  return best > MAX_YEAR_GAP ? [] : rows.filter(r => gap(r) === best)
}

function summarize(scope: FuelRealEstimate['scope'], rows: readonly FuelRealRow[]): FuelRealEstimate {
  const n = rows.reduce((s, r) => s + r.n, 0)
  const years = rows.map(r => r.modelYear)
  return {
    scope,
    yearFrom: Math.min(...years),
    yearTo: Math.max(...years),
    fuelCategory: rows[0]!.fuelCategory,
    powertrain: rows[0]!.powertrain,
    n,
    small: isSmallFuelRealSample(n),
    rwL100P25: weighted(rows, r => r.rwL100P25),
    rwL100P50: weighted(rows, r => r.rwL100P50),
    rwL100P75: weighted(rows, r => r.rwL100P75),
    rwKwh100P50: weighted(rows, r => r.rwKwh100P50),
    rwCo2P50: weighted(rows, r => r.rwCo2P50),
    officialL100P50: weighted(rows, r => r.officialL100P50),
    officialCo2P50: weighted(rows, r => r.officialCo2P50),
    gapPctP25: weighted(rows, r => r.gapPctP25),
    gapPctP50: weighted(rows, r => r.gapPctP50),
    gapPctP75: weighted(rows, r => r.gapPctP75),
    edsPctP50: weighted(rows, r => r.edsPctP50)
  }
}

/**
 * Picks the real-world figure for one car from the rows of ONE make (the caller filters by make key). Model match = the
 * `fuelMatch.ts` rule (`matchModelRows`). Then: powertrain and combustion fuel the registry says (a miss on either relaxes
 * to what exists), the engine within `CAPACITY_TOLERANCE`, and ONE powertrain/fuel combination (the one with the most vehicles).
 * Rows within `MAX_YEAR_GAP` years of the car give a year-scope estimate (closest year, ties to the later); an older or newer car
 * gets the roll-up of every year of the model (`scope: 'model'`). Null when nothing fits: hide, never guess.
 */
export function selectFuelRealWorld(
  makeRows: readonly FuelRealRow[],
  mdl: string,
  c: FuelRealCriteria
): FuelRealEstimate | null {
  let rows = matchModelRows(makeRows, mdl).filter(r => r.n > 0)
  if (rows.length === 0) return null

  const categories = resolveFuelCategories(c.fuel)
  const wanted = wantedPowertrains(categories)
  if (wanted?.length === 0) return null // a pure electric car
  if (wanted) rows = preferred(rows, r => wanted.includes(r.powertrain as FuelRealPowertrain))
  const combustion = categories.filter(x => x === 'petrol' || x === 'diesel')
  if (combustion.length > 0) rows = preferred(rows, r => combustion.includes(r.fuelCategory as 'petrol' | 'diesel'))
  const capacity = c.capacity && c.capacity > 0 ? c.capacity : null
  if (capacity) {
    rows = preferred(rows, r => r.ccMedian != null && Math.abs(r.ccMedian - capacity) / capacity <= CAPACITY_TOLERANCE)
  }

  // One powertrain/fuel combination: the biggest by vehicles.
  const totals = new Map<string, number>()
  for (const r of rows)
    totals.set(`${r.powertrain}|${r.fuelCategory}`, (totals.get(`${r.powertrain}|${r.fuelCategory}`) ?? 0) + r.n)
  const top = [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0]
  rows = rows.filter(r => `${r.powertrain}|${r.fuelCategory}` === top)

  const near = closestYear(rows, c.year)
  if (near.length > 0) {
    // Ties between year-1 and year+1: the later model year, as `fuelMatch.ts` does.
    const latest = Math.max(...near.map(r => r.modelYear))
    return summarize(
      'year',
      near.filter(r => r.modelYear === latest)
    )
  }
  return summarize('model', rows)
}
