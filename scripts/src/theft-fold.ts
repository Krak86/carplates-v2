/** Pure part of `theft-stats.ts`: folds resolved wanted cases and the fleet counts into `stats_theft` rows. */

export type TheftCase = {
  /** `make_slug/model_slug` of the case's model. */
  slugs: string
  /** Plate region of the record; null when unknown (counted in the all-regions row only). */
  region: string | null
  /** Still on the wanted list. */
  wanted: boolean
}

export type TheftRow = {
  makeSlug: string
  modelSlug: string
  region: string
  cases: number
  wanted: number
  fleet: number
}

type Cell = { cases: number; wanted: number; fleet: number }

/**
 * `fleet` maps `slugs` + '\t' + region ('' = all regions) to the registered cars. Rows: every model x region with a case, plus the
 * all-model row (empty slugs) for the average, per region and overall. A model's all-regions fleet comes from `fleet` too, so
 * regions outside the plate map still count in the overall row.
 */
export function foldTheft(cases: readonly TheftCase[], fleet: ReadonlyMap<string, number>): TheftRow[] {
  const cells = new Map<string, Cell>()
  const cell = (slugs: string, region: string): Cell => {
    const key = `${slugs}\t${region}`
    let c = cells.get(key)
    if (!c) {
      c = { cases: 0, wanted: 0, fleet: fleet.get(key) ?? 0 }
      cells.set(key, c)
    }
    return c
  }
  for (const k of cases) {
    for (const slugs of [k.slugs, '']) {
      for (const region of k.region ? ['', k.region] : ['']) {
        const c = cell(slugs, region)
        c.cases++
        if (k.wanted) c.wanted++
      }
    }
  }
  const out: TheftRow[] = []
  for (const [key, c] of cells) {
    const [slugs = '', region = ''] = key.split('\t')
    const [makeSlug = '', modelSlug = ''] = slugs.split('/')
    out.push({ makeSlug, modelSlug, region, cases: c.cases, wanted: c.wanted, fleet: c.fleet })
  }
  return out.sort((a, b) => b.cases - a.cases)
}
