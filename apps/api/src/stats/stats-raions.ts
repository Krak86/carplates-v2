import type { RaionStats, RaionStatsResponse } from '@carplates/shared'

export type RaionRow = { facet: string; oblast: string; raion: string; value: string; n: number }

/** Folds `stats_raion` rows (biggest first) into one entry per raion; `oblast` keeps only that oblast's raions. */
export function foldRaionStats(rows: readonly RaionRow[], oblast?: string): RaionStatsResponse {
  const meta = new Map<string, number>()
  const raions = new Map<string, RaionStats>()
  for (const r of rows) {
    if (r.facet === 'meta') {
      meta.set(r.value, r.n)
      continue
    }
    if (oblast !== undefined && r.oblast !== oblast) continue
    const key = `${r.oblast}|${r.raion}`
    const entry = raions.get(key) ?? {
      oblast: r.oblast,
      raion: r.raion,
      fleet: 0,
      models: [],
      fuels: [],
      hazards: 0,
      concentrations: 0,
      auctions: 0
    }
    if (r.facet === 'fleet') entry.fleet = r.n
    else if (r.facet === 'model') entry.models.push({ value: r.value, n: r.n })
    else if (r.facet === 'fuel') entry.fuels.push({ value: r.value, n: r.n })
    else if (r.facet === 'hazard' && r.value === 'concentration') entry.concentrations = r.n
    else if (r.facet === 'hazard') entry.hazards = r.n
    else if (r.facet === 'auction') entry.auctions = r.n
    raions.set(key, entry)
  }
  return {
    hazardYear: meta.get('hazard-year') ?? null,
    unresolved: meta.get('unresolved') ?? 0,
    noCode: meta.get('no-code') ?? 0,
    raions: [...raions.values()]
  }
}
