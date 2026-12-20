import {
  REGION_IDS,
  catalogMakeSchema,
  catalogMakesSchema,
  localizeRegion,
  regionBrandStatsResponseSchema,
  regionFacetStatsResponseSchema
} from '@carplates/shared'
import { z } from 'zod'

import { fetchJson, type FetchLike } from './http.ts'
import type { Locale } from './locales.ts'

/** Our own public API (apps/api), read at build time: the biggest makes and per-region fleet stats. */

export type ApiConfig = {
  baseUrl: string
  fetchImpl?: FetchLike | undefined
  sleep?: ((ms: number) => Promise<void>) | undefined
  /** Pause between calls: the catalog throttle is 60 per minute per IP. */
  pauseMs?: number | undefined
}

const MODELS_PER_BRAND = 12

export const brandSchema = z.object({
  make: z.string(),
  makeName: z.string(),
  n: z.number(),
  modelCount: z.number(),
  topBrand: z.string(),
  models: z.array(
    z.object({
      model: z.string(),
      modelName: z.string(),
      n: z.number(),
      yearMin: z.number().nullable(),
      yearMax: z.number().nullable()
    })
  )
})
export type Brand = z.infer<typeof brandSchema>

const entrySchema = z.object({ value: z.string(), n: z.number() })
export const regionStatSchema = z.object({
  /** Short id: the URL slug (`lviv`), from `REGION_IDS`. */
  region: z.string(),
  /** The registry's Ukrainian name (the key of every API response). */
  name: z.string(),
  names: z.object({ uk: z.string(), ru: z.string(), en: z.string() }),
  fleet: z.number(),
  brands: z.array(z.object({ brand: z.string(), n: z.number() })),
  models: z.array(entrySchema),
  fuels: z.array(entrySchema),
  origins: z.array(entrySchema)
})
export type RegionStat = z.infer<typeof regionStatSchema>

const sleepReal = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

function opts(config: ApiConfig): { fetchImpl?: FetchLike; sleep?: (ms: number) => Promise<void> } {
  return {
    ...(config.fetchImpl ? { fetchImpl: config.fetchImpl } : {}),
    ...(config.sleep ? { sleep: config.sleep } : {})
  }
}

/** The `limit` biggest indexable makes with their top models (1 + `limit` calls, spaced out). */
export async function fetchBrands(config: ApiConfig, limit: number): Promise<Brand[]> {
  const pause = config.pauseMs ?? 1100
  const wait = config.sleep ?? sleepReal
  const { makes } = catalogMakesSchema.parse(await fetchJson(`${config.baseUrl}/api/catalog/makes`, opts(config)))
  const picked = makes.filter(m => m.indexable).slice(0, limit)
  const out: Brand[] = []
  for (const summary of picked) {
    await wait(pause)
    const make = catalogMakeSchema.parse(
      await fetchJson(`${config.baseUrl}/api/catalog/${encodeURIComponent(summary.make)}`, opts(config))
    )
    out.push({
      make: make.make,
      makeName: make.makeName,
      n: make.n,
      modelCount: make.modelCount,
      topBrand: make.topBrand,
      models: make.models.slice(0, MODELS_PER_BRAND)
    })
  }
  return out
}

/** Merge `region-brands` and `region-facets` into one row per plate region; a name that has no short id is skipped. */
export function mergeRegionStats(
  brands: z.infer<typeof regionBrandStatsResponseSchema>,
  facets: z.infer<typeof regionFacetStatsResponseSchema>
): RegionStat[] {
  const facetByName = new Map(facets.regions.map(r => [r.region, r]))
  const ids: Readonly<Record<string, string>> = REGION_IDS
  const out: RegionStat[] = []
  for (const row of brands.regions) {
    const id = ids[row.region]
    const facet = facetByName.get(row.region)
    if (!id || !facet) continue
    const names = (['uk', 'ru', 'en'] as const satisfies readonly Locale[]).reduce(
      (acc, lang) => ({ ...acc, [lang]: localizeRegion(row.region, lang) }),
      {} as RegionStat['names']
    )
    out.push({
      region: id,
      name: row.region,
      names,
      fleet: row.fleet,
      brands: row.brands,
      models: facet.models,
      fuels: facet.fuels,
      origins: facet.origins
    })
  }
  return out
}

export async function fetchRegionStats(config: ApiConfig): Promise<RegionStat[]> {
  const wait = config.sleep ?? sleepReal
  const brands = regionBrandStatsResponseSchema.parse(
    await fetchJson(`${config.baseUrl}/api/stats/region-brands`, opts(config))
  )
  await wait(config.pauseMs ?? 1100)
  const facets = regionFacetStatsResponseSchema.parse(
    await fetchJson(`${config.baseUrl}/api/stats/region-facets`, opts(config))
  )
  return mergeRegionStats(brands, facets)
}
