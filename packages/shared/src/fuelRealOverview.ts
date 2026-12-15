import type { FuelRealModelRow, FuelRealOverview, FuelRealYearRow } from './fuelReal.js'
import { FUEL_REAL_FIRST_YEAR, FUEL_REAL_LAST_YEAR, FUEL_REAL_SMALL_N } from './fuelRealMatch.js'

/** Fewest vehicles for a model to enter a board or the PHEV list, and for a brand to be listed. */
export const FUEL_REAL_BOARD_MIN_N = 300
export const FUEL_REAL_BRAND_MIN_N = 2000
export const FUEL_REAL_BOARD_SIZE = 10
export const FUEL_REAL_PHEV_LIST = 12

/** The `fuel_real_world` columns the overview reads. */
export type FuelRealStatsRow = {
  make: string
  model: string
  makeKey: string
  modelKey: string
  modelYear: number
  fuelCategory: string
  powertrain: string
  n: number
  rwL100P50: number | null
  rwKwh100P50: number | null
  officialL100P50: number | null
  gapPctP50: number | null
  edsPctP50: number | null
}

type Measure = 'rwL100P50' | 'rwKwh100P50' | 'officialL100P50' | 'gapPctP50' | 'edsPctP50'
const MEASURES: readonly Measure[] = ['rwL100P50', 'rwKwh100P50', 'officialL100P50', 'gapPctP50', 'edsPctP50']

const round2 = (v: number): number => Math.round(v * 100) / 100

/** n-weighted mean of each measure over the rows that have it (a roll-up of medians: an approximation, said so in the UI). */
function pool(rows: readonly FuelRealStatsRow[]): Record<Measure, number | null> & { n: number } {
  const out = { n: 0 } as Record<Measure, number | null> & { n: number }
  for (const r of rows) out.n += r.n
  for (const m of MEASURES) {
    let sum = 0
    let weight = 0
    for (const r of rows) {
      const v = r[m]
      if (v == null) continue
      sum += v * r.n
      weight += r.n
    }
    out[m] = weight === 0 ? null : round2(sum / weight)
  }
  return out
}

const groupBy = <T>(rows: readonly T[], key: (r: T) => string): Map<string, T[]> => {
  const out = new Map<string, T[]>()
  for (const r of rows) {
    const k = key(r)
    const list = out.get(k)
    if (list) list.push(r)
    else out.set(k, [r])
  }
  return out
}

/** The catalog's per-year rows: no roll-up, oldest year first, biggest group first inside a year. */
export const fuelRealYearRows = (rows: readonly FuelRealStatsRow[]): FuelRealYearRow[] =>
  rows
    .map(r => ({
      year: r.modelYear,
      fuelCategory: r.fuelCategory,
      powertrain: r.powertrain,
      n: r.n,
      small: r.n < FUEL_REAL_SMALL_N,
      rwL100P50: r.rwL100P50,
      rwKwh100P50: r.rwKwh100P50,
      officialL100P50: r.officialL100P50,
      // a PHEV has no gap: its official value assumes a utility factor
      gapPctP50: r.powertrain === 'phev' ? null : r.gapPctP50,
      edsPctP50: r.edsPctP50
    }))
    .sort((a, b) => a.year - b.year || b.n - a.n)

function toModel(g: readonly FuelRealStatsRow[]): FuelRealModelRow {
  const p = pool(g)
  const first = g[0]!
  return {
    make: first.make,
    model: first.model,
    fuelCategory: first.fuelCategory,
    powertrain: first.powertrain,
    n: p.n,
    rwL100P50: p.rwL100P50,
    rwKwh100P50: p.rwKwh100P50,
    officialL100P50: p.officialL100P50,
    gapPctP50: first.powertrain === 'phev' ? null : p.gapPctP50,
    edsPctP50: p.edsPctP50
  }
}

/** Ranked combustion models of one fuel: all, sorted thirstiest first. */
function rankModels(models: readonly FuelRealModelRow[], fuel: string): FuelRealModelRow[] {
  return models
    .filter(
      m => m.fuelCategory === fuel && m.powertrain !== 'phev' && m.n >= FUEL_REAL_BOARD_MIN_N && m.rwL100P50 != null
    )
    .sort((a, b) => (b.rwL100P50 ?? 0) - (a.rwL100P50 ?? 0))
}

/** Every OBFCM group pooled into the roll-ups the /fuel panel and the rankings read. */
export function buildFuelRealOverview(rows: readonly FuelRealStatsRow[]): FuelRealOverview {
  const years = rows.map(r => r.modelYear)
  const yearFrom = years.length > 0 ? Math.min(...years) : FUEL_REAL_FIRST_YEAR
  const yearTo = years.length > 0 ? Math.max(...years) : FUEL_REAL_LAST_YEAR

  const groups = [...groupBy(rows, r => `${r.fuelCategory}|${r.powertrain}`).values()]
    .map(g => {
      const m = toModel(g)
      return {
        fuelCategory: m.fuelCategory,
        powertrain: m.powertrain,
        n: m.n,
        rwL100P50: m.rwL100P50,
        officialL100P50: m.officialL100P50,
        gapPctP50: m.gapPctP50
      }
    })
    .sort((a, b) => b.n - a.n)

  const brands = [
    ...groupBy(
      rows.filter(r => r.powertrain !== 'phev'),
      r => r.makeKey
    ).values()
  ]
    .map(g => {
      const p = pool(g)
      return {
        make: g[0]!.make,
        n: p.n,
        rwL100P50: p.rwL100P50,
        officialL100P50: p.officialL100P50,
        gapPctP50: p.gapPctP50
      }
    })
    .filter(b => b.n >= FUEL_REAL_BRAND_MIN_N && b.gapPctP50 != null)
    .sort((a, b) => (b.gapPctP50 ?? 0) - (a.gapPctP50 ?? 0))

  const models = [...groupBy(rows, r => `${r.makeKey}|${r.modelKey}|${r.fuelCategory}|${r.powertrain}`).values()].map(
    toModel
  )
  const petrol = rankModels(models, 'petrol')
  const diesel = rankModels(models, 'diesel')
  const ends = (list: readonly FuelRealModelRow[]): { thirsty: FuelRealModelRow[]; frugal: FuelRealModelRow[] } => ({
    thirsty: list.slice(0, FUEL_REAL_BOARD_SIZE),
    frugal: list.slice(-FUEL_REAL_BOARD_SIZE).reverse()
  })

  return {
    yearFrom,
    yearTo,
    vehicles: rows.reduce((s, r) => s + r.n, 0),
    groups,
    brands,
    boards: { petrol: ends(petrol), diesel: ends(diesel) },
    phev: {
      electricShare: pool(rows.filter(r => r.powertrain === 'phev')).edsPctP50,
      models: models
        .filter(m => m.powertrain === 'phev' && m.n >= FUEL_REAL_BOARD_MIN_N)
        .sort((a, b) => b.n - a.n)
        .slice(0, FUEL_REAL_PHEV_LIST)
    },
    rankedModels: petrol.length + diesel.length
  }
}
