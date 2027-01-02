import type { StatsRaionInsert } from '@carplates/db'

import { foldFacet } from './region-facet-fold.js'
import type { FacetCount } from './region-facet-fold.js'

/** A model or fuel cell below this many cars is not published (it could point at a person in a small settlement). */
export const MIN_CELL = 10

const SEP = '|'

export type RaionCount = { oblast: string; raion: string; key: string; value: string; n: number }

/**
 * Folds spellings per raion, keeps the `limit` biggest and drops cells under {@link MIN_CELL} (applied after folding, so
 * spellings that only together reach it are kept).
 */
export function foldRaionFacet(facet: string, rows: readonly RaionCount[], limit: number): StatsRaionInsert[] {
  const counts: FacetCount[] = rows.map(r => ({
    region: `${r.oblast}${SEP}${r.raion}`,
    key: r.key,
    value: r.value,
    n: r.n
  }))
  return foldFacet(facet, counts, limit)
    .filter(r => r.n >= MIN_CELL)
    .map(r => {
      const [oblast = '', raion = ''] = r.region.split(SEP)
      return { facet, oblast, raion, value: r.value, n: r.n }
    })
}
