import type { FiFleetYear, FiLongevityRow, FiOverview } from './fi.js'

/** Ages (years since first use) the longevity share looks at: mature = 5..24, old = 15..24. A window keeps young and ancient models comparable. */
export const FI_MATURE_AGE = 5
export const FI_OLD_AGE = 15
export const FI_LONGEVITY_MAX_AGE = 24
/**
 * A model counts only if it was on sale all along the window: at least `FI_LONGEVITY_MIN_YEARS` of the 20 first-use years in
 * ages 5-24 have `FI_LONGEVITY_YEAR_MIN_N` cars or more. A model that stopped selling long ago (all its cars old) or started
 * recently (none old yet) would otherwise score 100 % or 0 % for reasons that have nothing to do with how long cars last.
 */
export const FI_LONGEVITY_MIN_YEARS = 16
export const FI_LONGEVITY_YEAR_MIN_N = 20
/** Fewest still-registered mature cars for a compare row; the ranking uses its own, higher floor. */
export const FI_LONGEVITY_MIN_N = 300
export const FI_LONGEVITY_RANK_MIN_N = 2000
export const FI_LONGEVITY_BOARD = 15

export type FiLongevity = { mature: number; old: number; share: number }

/**
 * "Old-age share": of the model's cars first used 5-24 years ago that are still registered, how many are 15 or more years old.
 * Counts of what is on the road now (a model sold mostly long ago scores high even if few survived), so it is never a survival
 * rate. Needs a model sold all along the window (`FI_LONGEVITY_MIN_YEARS`) and `minMature` cars in it, else null (hide).
 */
export function fiOldShare(
  byYear: readonly { year: number; n: number }[],
  sourceYear: number,
  minMature = FI_LONGEVITY_MIN_N
): FiLongevity | null {
  let mature = 0
  let old = 0
  let years = 0
  for (const y of byYear) {
    const age = sourceYear - y.year
    if (age < FI_MATURE_AGE || age > FI_LONGEVITY_MAX_AGE || y.n <= 0) continue
    mature += y.n
    if (age >= FI_OLD_AGE) old += y.n
    if (y.n >= FI_LONGEVITY_YEAR_MIN_N) years += 1
  }
  if (years < FI_LONGEVITY_MIN_YEARS || mature < minMature) return null
  return { mature, old, share: old / mature }
}

export type FiRow = {
  makeKey: string
  modelKey: string
  make: string
  model: string
  firstUseYear: number
  fuel: string
  n: number
}

const AGE_BUCKETS = [
  ['new', 0],
  ['y1to5', 5],
  ['y6to10', 10],
  ['y11to20', 20],
  ['y21plus', Infinity]
] as const

const FLEET_YEARS = 31

const FUEL_SLOTS: readonly string[] = ['petrol', 'diesel', 'hev', 'phev', 'electric']

/** Fleet roll-ups from the per-model/year/fuel rows (everything the overview endpoint answers). Pure: the service only reads the rows. */
export function buildFiOverview(rows: readonly FiRow[], sourceDate: string): FiOverview {
  const sourceYear = Number(sourceDate.slice(0, 4))
  const years = new Map<number, FiFleetYear>()
  const fuels = new Map<string, number>()
  const models = new Map<string, { make: string; model: string; best: number; byYear: Map<number, number> }>()
  let cars = 0
  const buckets = AGE_BUCKETS.map(() => 0)

  for (const r of rows) {
    cars += r.n
    fuels.set(r.fuel, (fuels.get(r.fuel) ?? 0) + r.n)
    const age = Math.max(0, sourceYear - r.firstUseYear)
    const bucket = AGE_BUCKETS.findIndex(([, max]) => age <= max)
    buckets[bucket] = (buckets[bucket] ?? 0) + r.n

    const y = years.get(r.firstUseYear) ?? {
      year: r.firstUseYear,
      n: 0,
      petrol: 0,
      diesel: 0,
      hev: 0,
      phev: 0,
      electric: 0,
      other: 0
    }
    y.n += r.n
    const slot = (FUEL_SLOTS.includes(r.fuel) ? r.fuel : 'other') as
      'petrol' | 'diesel' | 'hev' | 'phev' | 'electric' | 'other'
    y[slot] += r.n
    years.set(r.firstUseYear, y)

    const key = `${r.makeKey}|${r.modelKey}`
    const m = models.get(key) ?? { make: r.make, model: r.model, best: 0, byYear: new Map<number, number>() }
    if (r.n > m.best) {
      m.best = r.n
      m.make = r.make
      m.model = r.model
    }
    m.byYear.set(r.firstUseYear, (m.byYear.get(r.firstUseYear) ?? 0) + r.n)
    models.set(key, m)
  }

  const ranked: FiLongevityRow[] = []
  for (const m of models.values()) {
    const share = fiOldShare(
      [...m.byYear].map(([year, n]) => ({ year, n })),
      sourceYear,
      FI_LONGEVITY_RANK_MIN_N
    )
    if (share) ranked.push({ make: m.make, model: m.model, ...share })
  }
  ranked.sort((a, b) => b.share - a.share || b.mature - a.mature)

  return {
    sourceYear,
    sourceDate,
    cars,
    byYear: [...years.values()]
      .filter(y => y.year > sourceYear - FLEET_YEARS && y.year <= sourceYear)
      .sort((a, b) => a.year - b.year),
    ageBuckets: AGE_BUCKETS.map(([key], i) => ({ key, n: buckets[i] ?? 0 })),
    fuels: [...fuels].map(([fuel, n]) => ({ fuel, n })).sort((a, b) => b.n - a.n),
    longest: ranked.slice(0, FI_LONGEVITY_BOARD),
    rankedModels: ranked.length
  }
}
