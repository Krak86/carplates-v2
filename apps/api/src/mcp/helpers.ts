import { catalogMakePath, catalogPath } from '@carplates/shared'
import type {
  CatalogMake,
  CatalogMakeSummary,
  SemanticHit,
  SimilarModel,
  StatsResponse,
  WantedStatsResponse
} from '@carplates/shared'

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean }

/** `/cars/x/y` -> `https://carsua.app/cars/x/y`; every MCP answer links back to the site. */
export const absoluteUrl = (siteUrl: string, path: string): string => new URL(path, siteUrl).toString()

export const jsonResult = (value: unknown): ToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(value) }]
})

export const errorResult = (message: string): ToolResult => ({
  content: [{ type: 'text', text: message }],
  isError: true
})

/** Hits with an in-app route get an absolute link; a chunk without a page keeps `null`. */
export const withHitUrls = (hits: SemanticHit[], siteUrl: string): SemanticHit[] =>
  hits.map(hit => ({ ...hit, url: hit.url ? absoluteUrl(siteUrl, hit.url) : null }))

export const withCatalogUrls = (models: SimilarModel[], siteUrl: string): (SimilarModel & { url: string })[] =>
  models.map(m => ({ ...m, url: absoluteUrl(siteUrl, catalogPath(m.make, m.model)) }))

/** Drops the per-year-and-brand / per-region-year grids: thousands of rows an agent cannot use and that cost tokens. */
export const trimOverview = (stats: StatsResponse): Omit<StatsResponse, 'byBrandYear' | 'byRegionYear'> => {
  const { byBrandYear: _brandYear, byRegionYear: _regionYear, ...rest } = stats
  return rest
}

/** Aggregates only: the lists of single stolen / found vehicles and plates are per-vehicle data and stay on the site. */
export const wantedAggregates = (
  stats: WantedStatsResponse
): Omit<WantedStatsResponse, 'recentStolen' | 'recentFound' | 'plates'> & {
  plates: Omit<NonNullable<WantedStatsResponse['plates']>, 'recent'> | null
} => {
  const { recentStolen: _stolen, recentFound: _found, plates, ...rest } = stats
  if (!plates) return { ...rest, plates: null }
  const { recent: _recent, ...plateAggregates } = plates
  return { ...rest, plates: plateAggregates }
}

export const withMakeUrls = (makes: CatalogMakeSummary[], siteUrl: string): (CatalogMakeSummary & { url: string })[] =>
  makes.map(m => ({ ...m, url: absoluteUrl(siteUrl, catalogMakePath(m.make)) }))

export const withModelUrls = (make: CatalogMake, siteUrl: string): CatalogMake & { url: string } => ({
  ...make,
  url: absoluteUrl(siteUrl, catalogMakePath(make.make)),
  models: make.models.map(m => ({ ...m, url: absoluteUrl(siteUrl, catalogPath(make.make, m.model)) }))
})
