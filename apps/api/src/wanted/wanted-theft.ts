import { theftHasEnoughData, theftPer10k } from '@carplates/shared'
import type { TheftCell, TheftModelRow, TheftRanking, TheftRegionModelRow, TheftResponse } from '@carplates/shared'

export type TheftRow = {
  makeSlug: string
  modelSlug: string
  region: string
  cases: number
  wanted: number
  fleet: number
  asOf: string
}
export type TheftNames = ReadonlyMap<string, { makeName: string; modelName: string }>

/** Rows listed per ranking. */
export const THEFT_TOP = 40
/** Regions listed on a model's lookup. */
export const THEFT_TOP_REGIONS = 5

const cellOf = (r: TheftRow): TheftCell => ({ cases: r.cases, wanted: r.wanted, fleet: r.fleet })
const EMPTY: TheftCell = { cases: 0, wanted: 0, fleet: 0 }
const latest = (rows: readonly TheftRow[]): string | null => rows.map(r => r.asOf).sort()[rows.length - 1] ?? null
const byRate = (a: TheftCell, b: TheftCell): number => (theftPer10k(b) ?? 0) - (theftPer10k(a) ?? 0)

/**
 * `theft` block of `/api/wanted/stats` from `stats_theft` rows: the all-model average and the models / region x model cells that
 * pass the minimum-sample gate (never a thin one), highest rate first, only those with a catalog name.
 */
export function foldTheftRanking(rows: readonly TheftRow[], names: TheftNames): TheftRanking {
  const overall = rows.find(r => r.makeSlug === '' && r.region === '')
  const named = (r: TheftRow): TheftModelRow | null => {
    const n = names.get(`${r.makeSlug}/${r.modelSlug}`)
    return n ? { make: r.makeSlug, model: r.modelSlug, ...n, ...cellOf(r) } : null
  }
  const ranked = <T extends TheftCell>(list: (T | null)[]): T[] =>
    list
      .filter((x): x is T => x !== null && theftHasEnoughData(x))
      .sort(byRate)
      .slice(0, THEFT_TOP)
  const byModel: TheftModelRow[] = ranked(rows.filter(r => r.makeSlug !== '' && r.region === '').map(named))
  const byRegionModel: TheftRegionModelRow[] = ranked(
    rows
      .filter(r => r.makeSlug !== '' && r.region !== '')
      .map(r => {
        const m = named(r)
        return m ? { ...m, region: r.region } : null
      })
  )
  return { asOf: latest(rows), overall: overall ? cellOf(overall) : EMPTY, byModel, byRegionModel }
}

/** `GET /api/wanted/theft` for one model: its all-regions cell, the average, and the regions with the most cases of it. */
export function foldTheftModel(rows: readonly TheftRow[], slugs: { make: string; model: string }): TheftResponse {
  const overall = rows.find(r => r.makeSlug === '' && r.region === '')
  const mine = rows.filter(r => r.makeSlug === slugs.make && r.modelSlug === slugs.model)
  const all = mine.find(r => r.region === '')
  return {
    asOf: latest(rows),
    overall: overall ? cellOf(overall) : EMPTY,
    model: all ? cellOf(all) : null,
    regions: mine
      .filter(r => r.region !== '')
      .sort((a, b) => b.cases - a.cases)
      .slice(0, THEFT_TOP_REGIONS)
      .map(r => ({ region: r.region, ...cellOf(r) }))
  }
}
