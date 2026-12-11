import { catalogMakePath, catalogPath } from '@carplates/shared'
import type {
  CatalogMake,
  CatalogMakeSummary,
  SemanticHit,
  SimilarModel,
  StatsMetrics,
  StatsResponse,
  WantedStatsResponse
} from '@carplates/shared'

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean }

/** `/cars/x/y` -> `https://carsua.app/cars/x/y`; every MCP answer links back to the site. */
export const absoluteUrl = (siteUrl: string, path: string): string => new URL(path, siteUrl).toString()

export const jsonResult = (value: unknown): ToolResult => {
  const text = JSON.stringify(value)
  if (text.length > MAX_RESULT_CHARS) {
    return errorResult(
      `The answer is too large (${text.length} characters). Ask for a narrower topic or a smaller limit.`
    )
  }
  return { content: [{ type: 'text', text }] }
}

export const errorResult = (message: string): ToolResult => ({
  content: [{ type: 'text', text: message }],
  isError: true
})

/** Hits with an in-app route get an absolute link; a chunk without a page keeps `null`. */
export const withHitUrls = (hits: SemanticHit[], siteUrl: string): SemanticHit[] =>
  hits.map(hit => ({ ...hit, url: hit.url ? absoluteUrl(siteUrl, hit.url) : null }))

export const withCatalogUrls = (models: SimilarModel[], siteUrl: string): (SimilarModel & { url: string })[] =>
  models.map(m => ({ ...m, url: absoluteUrl(siteUrl, catalogPath(m.make, m.model)) }))

/** Longest list an MCP stats answer carries: the registry has ~36k brand spellings and ~350 body values, an agent needs the head. */
export const MAX_OVERVIEW_ROWS = 50
/** Upper bound for any tool answer in characters (~25k tokens); a test holds every tool under it. */
export const MAX_RESULT_CHARS = 100_000

const biggest = <T extends StatsMetrics>(rows: T[]): T[] =>
  [...rows].sort((a, b) => b.totalRows - a.totalRows).slice(0, MAX_OVERVIEW_ROWS)

/**
 * Drops the per-year-and-brand / per-region-year grids (thousands of rows an agent cannot use) and cuts the brand and body lists to the
 * biggest 50 by rows, keeping the full counts in `brandCount` / `bodyCount`. Topic `brands` has the 100 biggest brands.
 */
export const trimOverview = (
  stats: StatsResponse
): Omit<StatsResponse, 'byBrandYear' | 'byRegionYear'> & { brandCount: number; bodyCount: number } => {
  const { byBrandYear: _brandYear, byRegionYear: _regionYear, ...rest } = stats
  return {
    ...rest,
    byBrand: biggest(rest.byBrand),
    byBody: biggest(rest.byBody),
    brandCount: rest.byBrand.length,
    bodyCount: rest.byBody.length
  }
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
