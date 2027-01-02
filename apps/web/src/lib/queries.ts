import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { normalizePlate } from '@carplates/shared'
import type {
  AdminLogsQueryInput,
  AdminVectorMissesQuery,
  AuctionListQuery,
  CardBundleResponse,
  LossCategory,
  MarketKind,
  MotFuelHint,
  PlateLookupResponse,
  SemanticLang,
  ShowroomFilter,
  StatsFieldDimension,
  StockRange,
  VdbVehicleClass
} from '@carplates/shared'

import {
  ApiError,
  getAdminAnalytics,
  getAdminCloudflare,
  getAlarmHistory,
  getAlarmStats,
  getAlarms,
  getChatStatus,
  getDreamSummary,
  getLosses,
  getLossesHistory,
  getRoadSafetyCauses,
  getRoadSafetyRegions,
  getRoadSafetyRoads,
  getRoadSafetyHazards,
  getRoadSafetyTime,
  getCatalogLookup,
  getSemanticSearch,
  getSimilarModels,
  getBrandPronunciation,
  getSpeechStatus,
  getCatalogMake,
  getCatalogMakes,
  getCatalogModel,
  getCatalogYears,
  getAdminLinks,
  getAdminLogContainers,
  getAdminLogs,
  getAdminAiUsage,
  getAdminChatQuality,
  getAdminVectorMisses,
  getAdminVectors,
  getAdminServer,
  getAdminStats,
  getAdminDigest,
  getAdminUsers,
  getAuthConfig,
  getContactConfig,
  getSessions,
  getMyShares,
  getShare,
  getSignInMethods,
  getCardBundle,
  getFeatures,
  getSession,
  decodeVin,
  getCncapRatings,
  getEuroNcapRatings,
  getFuelEconomy,
  getFx,
  getRdw,
  getOpenEv,
  getMot,
  getCaRecalls,
  getAuctionLots,
  getAuctionList,
  getAuctionStats,
  getWanted,
  getWantedStats,
  getMarket,
  getMarketDetail,
  getGenerationGrowth,
  getGenerations,
  getWikiSpecs,
  getNhtsaComplaints,
  getNhtsaRecalls,
  getFiOverview,
  getFiStats,
  getFuelRealOverview,
  getFuelRealYears,
  getRdwRecalls,
  getOrigin,
  getVdb,
  getVdbStats,
  getFuelStats,
  getPowertrainStats,
  getNews,
  getNewsPage,
  getSocial,
  getStock,
  getStockNews,
  getStockQuote,
  getReviews,
  getSafetyStats,
  getIihsRatings,
  getJncapRatings,
  getKncapRatings,
  getSafetyRatings,
  getDataStatus,
  getStats,
  getStatsField,
  getEvStats,
  getImportsStats,
  getMonthlyStats,
  getAuctionPrices,
  getOwnershipStats,
  getVinFlagTotals,
  getTheft,
  getOriginStats,
  getRegionBrandStats,
  getBrandStats,
  getRegionFacetStats,
  getRaionStats,
  getSizeModels,
  getStatsDistribution,
  getStatsTop,
  getUkraineGeography,
  getAlarmGeography,
  getModels3d,
  getTuning,
  getShowroom,
  getShowroomDetail,
  getModels360,
  getVehiclePhotos,
  getWikiImage,
  getWikiInfo,
  getWikiPaintMask,
  getWikiPhotos,
  getWikiRecolor,
  lookupPlate,
  plateHistory,
  searchVehicles,
  suggestBodies,
  getOperations,
  suggestBrands,
  suggestModels
} from '@/lib/api'
import { embeddedCatalogMake, embeddedCatalogMakes, embeddedCatalogModel } from '@/lib/catalog-embed'
import type { FuelEconomyParams, OriginParams, VehicleSearchFilters } from '@/lib/api'
import { listComparisons } from '@/lib/compare-db'
import { isFavorited, listFavorites } from '@/lib/favorites-db'
import type { FavoriteKind } from '@/lib/favorites-db'
import { listVisits } from '@/lib/history-db'
import { NEWS_PAGE_SIZE } from '@/lib/news'
import { upperBrand } from '@/lib/display-brand'
import { localModelsBytes } from '@/lib/local-models'
import { getLocalDataSummary, getStorageEstimate } from '@/lib/offline-storage'

/** The bundle is a nicety: past this it is dropped and the chips ask for their data themselves. */
const CARD_BUNDLE_TIMEOUT_MS = 4000

/**
 * Writes the card bundle's parts into the query keys the card's chips and sections read, so they find their data in the
 * cache instead of each asking the server. Never over data already there; a null part is simply left to its own query.
 */
export function seedCardBundle(
  client: QueryClient,
  vehicle: Pick<PlateLookupResponse['current'], 'brand' | 'model' | 'makeYear' | 'kind'>,
  bundle: CardBundleResponse | null
): void {
  if (!bundle) return
  const { brand, model, makeYear: year, kind } = vehicle
  const seed = (key: QueryKey, data: unknown): void => {
    if (data != null && client.getQueryData(key) === undefined) client.setQueryData(key, data)
  }

  if (brand && model) {
    seed(vdbQuery(brand, model, kind).queryKey, bundle.vdb)
    if (year) seed(rdwQuery(brand, model, year, kind).queryKey, bundle.rdw)
    if (year) seed(wikiSpecsQuery(brand, model, year).queryKey, bundle.wikiSpecs)
    seed(openEvQuery(brand, model).queryKey, bundle.ev)
    seed(models3dQuery(brand, model).queryKey, bundle.models3d)
    seed(models360Query(brand, model).queryKey, bundle.models360)
  }
  seed(fxQuery().queryKey, bundle.fx)
  if (brand || model) seed(wikiImageQuery(brand ?? '', model ?? '', year).queryKey, bundle.wikiImage)
}

// The plate row plus — in parallel, not after it — the card bundle: the chips' reference data resolved server-side from
// the plate alone, seeded into the chips' own query keys before the card first renders. A failed or slow bundle never
// fails the lookup; the chips then fetch as they always did.
export function plateQuery(raw: string) {
  const plate = normalizePlate(raw)
  return queryOptions({
    queryKey: ['plate', plate],
    queryFn: async ({ client }) => {
      const [data, bundle] = await Promise.all([
        lookupPlate(plate),
        getCardBundle(plate, AbortSignal.timeout(CARD_BUNDLE_TIMEOUT_MS)).catch(() => null)
      ])
      seedCardBundle(client, data.current, bundle)
      return data
    }
  })
}

// Free-text search: online-only (the `semantic` head is in no offline group, so it is never persisted). The edge caches
// the answer for an hour, so a short staleTime only saves the round trip; a 503 / 400 is not retried.
export function semanticSearchQuery(q: string, lang: SemanticLang) {
  return queryOptions({
    queryKey: ['semantic', lang, q],
    queryFn: ({ signal }) => getSemanticSearch(q, lang, signal),
    staleTime: 5 * 60_000,
    retry: (count, error) => !(error instanceof ApiError) && count < 1
  })
}

// "Common faults" (UK MOT, A5e): the same free text with `source=mot`; the API reads the model and mileage from it and answers
// `miss` when no model is named. Kept apart from the unfiltered search, whose default sources leave `mot` out.
export function semanticFaultsQuery(q: string, lang: SemanticLang) {
  return queryOptions({
    queryKey: ['semantic', 'mot', lang, q],
    queryFn: ({ signal }) => getSemanticSearch(q, lang, signal, { source: 'mot' }),
    staleTime: 5 * 60_000,
    retry: (count, error) => !(error instanceof ApiError) && count < 1
  })
}

// Recall search scoped to one model page (`<makeSlug>/<modelSlug>`, A4b): online-only like the free-text search, same retry rule.
export function recallSearchQuery(q: string, lang: SemanticLang, modelKey: string) {
  return queryOptions({
    queryKey: ['semantic', 'recall', lang, modelKey, q],
    queryFn: ({ signal }) => getSemanticSearch(q, lang, signal, { source: 'recall', forModel: modelKey }),
    staleTime: 5 * 60_000,
    retry: (count, error) => !(error instanceof ApiError) && count < 1
  })
}

// Similar models: online-only like the free-text search (the `semantic` head is in no offline group); the edge caches it for an hour.
export function similarModelsQuery(make: string, model: string, lang: SemanticLang) {
  return queryOptions({
    queryKey: ['semantic', 'similar', lang, make, model],
    queryFn: ({ signal }) => getSimilarModels(make, model, lang, signal),
    staleTime: 5 * 60_000,
    retry: (count, error) => !(error instanceof ApiError) && count < 1
  })
}

export function plateHistoryQuery(raw: string) {
  const plate = normalizePlate(raw)
  return queryOptions({ queryKey: ['plate', plate, 'history'], queryFn: () => plateHistory(plate) })
}

export function vinQuery(raw: string) {
  const vin = raw.trim().toUpperCase()
  return queryOptions({ queryKey: ['vin', vin], queryFn: () => decodeVin(vin) })
}

// Local IndexedDB reads — networkMode 'always' so they aren't paused while offline.
export function historyQuery() {
  return queryOptions({ queryKey: ['history'], queryFn: listVisits, networkMode: 'always' })
}

export function favoritesQuery() {
  return queryOptions({ queryKey: ['favorites'], queryFn: listFavorites, networkMode: 'always' })
}

export function savedComparisonsQuery() {
  return queryOptions({
    queryKey: ['compare', 'saved'],
    queryFn: listComparisons,
    staleTime: Infinity,
    networkMode: 'always'
  })
}

export function favoriteQuery(kind: FavoriteKind, value: string) {
  return queryOptions({
    queryKey: ['favorite', kind, value],
    queryFn: () => isFavorited(kind, value),
    networkMode: 'always'
  })
}

// Origin-wide usage (app shell + saved results + cached images), not just the query cache.
export function storageEstimateQuery() {
  return queryOptions({
    queryKey: ['storage-estimate'],
    queryFn: getStorageEstimate,
    staleTime: 0,
    networkMode: 'always'
  })
}

/** Bytes the downloaded on-device AI models take (translation, hero 3D depth). */
export function localModelsBytesQuery() {
  return queryOptions({
    queryKey: ['local-models-bytes'],
    queryFn: localModelsBytes,
    staleTime: 0,
    networkMode: 'always'
  })
}

export function localDataSummaryQuery() {
  return queryOptions({
    queryKey: ['local-data-summary'],
    queryFn: getLocalDataSummary,
    staleTime: 0,
    networkMode: 'always'
  })
}

// The registry's real date span + the cron run log. Small and online-only; the cron moves it at most a few times a day.
export function dataStatusQuery() {
  return queryOptions({ queryKey: ['data-status'], queryFn: getDataStatus, staleTime: 5 * 60_000 })
}

// Only changes on the monthly ingest cron (see PLAN.md, "Registry statistics") — never refetch on its own.
export function statsQuery() {
  return queryOptions({ queryKey: ['stats'], queryFn: getStats, staleTime: Infinity })
}

// The four leaderboards only (a few KB) — what the home panel, ResultCard badges and the export need,
// instead of the full ~14 MB statsQuery(). Same monthly-ingest cadence, so same never-refetch policy.
export function statsTopQuery() {
  return queryOptions({ queryKey: ['stats', 'top'], queryFn: getStatsTop, staleTime: Infinity })
}

// Fleet histograms behind the Performance panel's percentile bars (~60 buckets, changes only on a spec-stats rebuild).
export function statsDistributionQuery() {
  return queryOptions({ queryKey: ['stats', 'distribution'], queryFn: getStatsDistribution, staleTime: Infinity })
}

// Per-model body + dimensions behind the /read articles and size explorer (~3.7k rows, a rollup rebuilt with the spec stats).
export function sizeModelsQuery() {
  return queryOptions({ queryKey: ['stats', 'size-models'], queryFn: getSizeModels, staleTime: Infinity })
}

// Top brands per plate region behind the /stats map logo layer (a small rollup rebuilt with the derived stats).
export function regionBrandStatsQuery() {
  return queryOptions({ queryKey: ['stats', 'region-brands'], queryFn: getRegionBrandStats, staleTime: Infinity })
}

// Top models, fuel split and brand countries per plate region behind the /stats map modes.
export function brandStatsQuery() {
  return queryOptions({ queryKey: ['stats', 'brands'], queryFn: getBrandStats, staleTime: Infinity })
}

export function regionFacetStatsQuery() {
  return queryOptions({ queryKey: ['stats', 'region-facets'], queryFn: getRegionFacetStats, staleTime: Infinity })
}

export function raionStatsQuery() {
  return queryOptions({ queryKey: ['stats', 'raions'], queryFn: getRaionStats, staleTime: Infinity })
}

export function evStatsQuery() {
  return queryOptions({ queryKey: ['stats', 'ev'], queryFn: getEvStats, staleTime: Infinity })
}

export function importsStatsQuery() {
  return queryOptions({ queryKey: ['stats', 'imports'], queryFn: getImportsStats, staleTime: Infinity })
}

// Owner holding time: a rollup rebuilt with the registry (monthly), online-only like the other /stats panels.
// Forced-sale prices by age: live data like the auction stats (online-only, no offline group).
export function auctionPricesQuery(make?: string, model?: string, source?: string) {
  return queryOptions({
    queryKey: ['auctions', 'prices', make ?? '', model ?? '', source ?? ''],
    queryFn: () => getAuctionPrices(make, model, source),
    staleTime: 60 * 60_000,
    retry: false
  })
}

export function ownershipStatsQuery(make?: string, model?: string) {
  return queryOptions({
    queryKey: ['stats', 'ownership', make ?? '', model ?? ''],
    queryFn: () => getOwnershipStats(make, model),
    staleTime: Infinity,
    retry: false
  })
}

// VIN consistency flag totals: a rollup rebuilt with the registry, online-only like the other /stats panels.
export function vinFlagTotalsQuery() {
  return queryOptions({
    queryKey: ['stats', 'vin-flags'],
    queryFn: getVinFlagTotals,
    staleTime: Infinity,
    retry: false
  })
}

export function monthlyStatsQuery() {
  return queryOptions({ queryKey: ['stats', 'monthly'], queryFn: getMonthlyStats, staleTime: Infinity })
}

export function originStatsQuery() {
  return queryOptions({ queryKey: ['stats', 'origin'], queryFn: getOriginStats, staleTime: Infinity })
}

// One dimension's breakdown for a ResultCard "?" popover — a few dozen rows.
export function statsFieldQuery(dimension: StatsFieldDimension) {
  return queryOptions({
    queryKey: ['stats', 'field', dimension],
    queryFn: () => getStatsField(dimension),
    staleTime: Infinity
  })
}

// Illustrative stock photos for a brand/model/year — never refetch once fetched.
export function vehiclePhotosQuery(brand: string, model: string, year: number | null) {
  return queryOptions({
    queryKey: ['photos', brand, model, year],
    queryFn: () => getVehiclePhotos(brand, model, year),
    staleTime: Infinity
  })
}

// Hero photo for a brand/model/year (our stored row, live Wikimedia only as a server-side fallback) — never refetch once fetched.
export function wikiImageQuery(brand: string, model: string, year: number | null) {
  return queryOptions({
    queryKey: ['wiki', 'image', brand, model, year],
    queryFn: () => getWikiImage(brand, model, year),
    staleTime: Infinity
  })
}

// Paint scan of the stored hero photo for the colour filter. Online only, no offline-cache entry (the filter is decoration,
// the original photo is the offline fallback), never retried: a failure just means no filter.
export function wikiRecolorQuery(brand: string, model: string, year: number | null) {
  return queryOptions({
    queryKey: ['wiki', 'recolor', brand, model, year],
    queryFn: () => getWikiRecolor(brand, model, year),
    staleTime: Infinity,
    retry: false
  })
}

// Extra photos of the model (hero pick + strip). Online only, no offline-cache entry (decoration), a failure just means no extra photos.
export function wikiPhotosQuery(brand: string, model: string, year: number | null, color: string | null) {
  return queryOptions({
    queryKey: ['wiki', 'photos', brand, model, year, color],
    queryFn: () => getWikiPhotos(brand, model, year, color),
    staleTime: Infinity,
    retry: false
  })
}

// The decoded mask bytes of a recolour (immutable per URL: `?v=` busts it after a rescan).
export function wikiPaintMaskQuery(maskUrl: string) {
  return queryOptions({
    queryKey: ['wiki', 'paint-mask', maskUrl],
    queryFn: () => getWikiPaintMask(maskUrl),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    retry: false
  })
}

// Photo of this model year — or, with `yearBack`, the nearest of that many earlier years — for the new-cars side widget — never refetch once fetched.
export function showcaseImageQuery(brand: string, model: string, year: number, yearBack = 0) {
  // Registry brands can carry the model ("LAND ROVER  RANGE ROVER EVOQUE"): the showcase row is per bare make.
  const make = upperBrand(brand)
  return queryOptions({
    queryKey: ['wiki', 'showcase', 'v2', make, model, year, yearBack],
    queryFn: () => getWikiImage(make, model, year, true, yearBack),
    staleTime: Infinity
  })
}

// Wikipedia article text for a brand/model — live-fetched, requested only once the Wikipedia section is opened; never refetch once fetched.
export function wikiInfoQuery(brand: string, model: string, lang: string, year: number | null) {
  return queryOptions({
    queryKey: ['wiki', brand, model, lang, year],
    queryFn: () => getWikiInfo(brand, model, lang, year),
    staleTime: Infinity
  })
}

// NHTSA crash test ratings for a make/model/year (US-market only) — immutable once published.
export function safetyRatingsQuery(make: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['safety', make, model, year],
    queryFn: () => getSafetyRatings(make, model, year),
    staleTime: Infinity
  })
}

// Euro NCAP ratings — scraped and persisted (pnpm ingest:euroncap), not fetched live.
export function euroNcapRatingsQuery(make: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['safety', 'euroncap', make, model, year],
    queryFn: () => getEuroNcapRatings(make, model, year),
    staleTime: Infinity
  })
}

// JNCAP (Japan, NASVA) ratings — scraped and persisted (pnpm ingest:jncap), not fetched live.
export function jncapRatingsQuery(make: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['safety', 'jncap', make, model, year],
    queryFn: () => getJncapRatings(make, model, year),
    staleTime: Infinity
  })
}

// C-NCAP (China, CATARC) ratings — scraped and persisted (pnpm ingest:cncap), not fetched live.
export function cncapRatingsQuery(make: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['safety', 'cncap', make, model, year],
    queryFn: () => getCncapRatings(make, model, year),
    staleTime: Infinity
  })
}

// KNCAP (Korea, MOLIT/KoROAD) ratings — scraped and persisted (pnpm ingest:kncap), not fetched live.
export function kncapRatingsQuery(make: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['safety', 'kncap', make, model, year],
    queryFn: () => getKncapRatings(make, model, year),
    staleTime: Infinity
  })
}

// IIHS (US, insurance-industry-funded) ratings — scraped and persisted (pnpm ingest:iihs), not fetched live.
export function iihsRatingsQuery(make: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['safety', 'iihs', make, model, year],
    queryFn: () => getIihsRatings(make, model, year),
    staleTime: Infinity
  })
}

// Fuel consumption + CO2 estimate — persisted reference data (pnpm ingest:fuel), not fetched live.
export function fuelEconomyQuery(params: FuelEconomyParams) {
  return queryOptions({
    queryKey: ['fuel', params.make, params.model, params.year, params.fuel ?? null, params.capacity ?? null],
    queryFn: () => getFuelEconomy(params),
    staleTime: Infinity
  })
}

// VehiclesDB cross-market facts (pnpm ingest:vehiclesdb) — persisted reference data, cached offline like fuel.
export function vdbQuery(brand: string, model: string, kind?: string | null) {
  return queryOptions({
    queryKey: ['vdb', brand, model, kind ?? null],
    queryFn: () => getVdb(brand, model, kind),
    staleTime: Infinity
  })
}

// Brand pronunciation (pnpm ingest:brand-pronounce) - persisted reference data, cached offline like origin. Respellings are hand-edited
// (overrides CSV), so it is not `staleTime: Infinity`: a day, then a refetch. The trailing key part is bumped when the shape or the data
// of every make changes at once, to drop what is already persisted on users' devices (v2 = English respelling for all makes).
export function brandPronunciationQuery(slug: string) {
  return queryOptions({
    queryKey: ['brand-pronunciation', slug, 'v2'],
    queryFn: () => getBrandPronunciation(slug),
    staleTime: 24 * 60 * 60 * 1000,
    retry: false
  })
}

// Brand origin (Wikidata + NHTSA WMI, pnpm ingest:brand-origin) — persisted reference data, cached offline like vdb.
export function originQuery(params: OriginParams) {
  return queryOptions({
    queryKey: [
      'origin',
      params.brand,
      params.model ?? null,
      params.year ?? null,
      params.vin ?? null,
      params.plantCountry ?? null
    ],
    queryFn: () => getOrigin(params),
    staleTime: Infinity
  })
}

// RDW (Dutch register) specs aggregates (pnpm ingest:rdw) — persisted reference data, cached offline like vdb.
export function rdwQuery(brand: string, model: string, year: number, kind?: string | null) {
  return queryOptions({
    queryKey: ['rdw', brand, model, year, kind ?? null],
    queryFn: () => getRdw(brand, model, year, kind),
    staleTime: Infinity
  })
}

// Finnish register (Traficom) aggregates for a model (pnpm ingest:traficom) — persisted reference data, cached offline in the fi-stats group.
export function fiStatsQuery(brand: string, model: string, year: number, fuel?: string | null, kind?: string | null) {
  return queryOptions({
    queryKey: ['fi-stats', brand, model, year, fuel ?? null, kind ?? null],
    queryFn: () => getFiStats(brand, model, year, fuel, kind),
    staleTime: Infinity
  })
}

// Finnish fleet roll-ups for /stats and the longest-living ranking, and OBFCM roll-ups for /fuel and the rankings: online-only
// (heads outside OFFLINE_LIMITS), stable until the next re-ingest.
export function fiOverviewQuery() {
  return queryOptions({ queryKey: ['fi-overview'], queryFn: getFiOverview, staleTime: Infinity })
}

export function fuelRealOverviewQuery() {
  return queryOptions({ queryKey: ['fuel-real-overview'], queryFn: getFuelRealOverview, staleTime: Infinity })
}

// OBFCM real-world fuel of one model by registration year (catalog block): online-only like the catalog itself.
export function fuelRealYearsQuery(make: string, model: string) {
  return queryOptions({
    queryKey: ['fuel-real-years', make, model],
    queryFn: () => getFuelRealYears(make, model),
    staleTime: Infinity
  })
}

// RDW recall campaigns for a model (pnpm ingest:rdw-recalls) — persisted reference data, cached offline in the rdw group.
export function rdwRecallsQuery(brand: string, model: string) {
  return queryOptions({
    queryKey: ['rdw', 'recalls', brand, model],
    queryFn: () => getRdwRecalls(brand, model),
    staleTime: Infinity
  })
}

// Canadian recall campaigns without a US twin for a model-year (pnpm ingest:ca-recalls) — persisted reference data, cached offline in the rdw group.
export function caRecallsQuery(brand: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['rdw', 'ca-recalls', brand, model, year],
    queryFn: () => getCaRecalls(brand, model, year),
    staleTime: Infinity
  })
}

// Car generation of a model-year (pnpm ingest:generations) — persisted reference data, cached offline in the rdw group.
export function generationQuery(brand: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['rdw', 'generations', brand, model, year],
    queryFn: () => getGenerations(brand, model, year),
    staleTime: Infinity
  })
}

// Every generation of a model with its typical size, for /read/generations — online-only (not in the rdw offline group).
export function generationGrowthQuery(brand: string, model: string) {
  return queryOptions({
    queryKey: ['generations', 'growth', brand, model],
    queryFn: () => getGenerationGrowth(brand, model),
    staleTime: Infinity
  })
}

// Wikipedia catalogue figures (engines, layout, gap dimensions) of the generation — persisted reference data, offline in the rdw group.
export function wikiSpecsQuery(brand: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['rdw', 'wikispecs', brand, model, year],
    queryFn: () => getWikiSpecs(brand, model, year),
    staleTime: Infinity
  })
}

// NHTSA (US) recall campaigns for a model-year — served from our Postgres copy of the bulk files; kept in the offline 'safety' group.
export function nhtsaRecallsQuery(make: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['safety', 'nhtsa-recalls', make, model, year],
    queryFn: () => getNhtsaRecalls(make, model, year),
    staleTime: Infinity
  })
}

// NHTSA (US) owner-complaint summary for a model-year — served from our Postgres copy of the bulk files; offline 'safety' group.
export function nhtsaComplaintsQuery(make: string, model: string, year: number) {
  return queryOptions({
    queryKey: ['safety', 'nhtsa-complaints', make, model, year],
    queryFn: () => getNhtsaComplaints(make, model, year),
    staleTime: Infinity
  })
}

// Open EV Data variants for a model (pnpm ingest:open-ev) — persisted reference data, cached offline in the rdw group.
export function openEvQuery(brand: string, model: string) {
  return queryOptions({
    queryKey: ['rdw', 'ev', brand, model],
    queryFn: () => getOpenEv(brand, model),
    staleTime: Infinity
  })
}

// UK MOT fail / advisory rates by mileage for a model (pnpm ingest:mot) — online-only, loaded when the "Common faults" section opens.
export function motQuery(brand: string, model: string, year: number, kind?: string | null, fuel?: MotFuelHint) {
  return queryOptions({
    queryKey: ['mot', brand, model, year, kind ?? null, fuel ?? null],
    queryFn: () => getMot(brand, model, year, kind, fuel),
    staleTime: Infinity
  })
}

// NBU official UAH rates (cached daily by the API) — online-only; the value chip falls back to euros without them.
export function fxQuery() {
  return queryOptions({
    queryKey: ['fx'],
    queryFn: getFx,
    staleTime: 60 * 60 * 1000,
    retry: false
  })
}

// Registry-by-popularity rollup for the /stats markets panel — online-only, like fuelStatsQuery.
export function vdbStatsQuery(kind: VdbVehicleClass = 'car') {
  return queryOptions({
    queryKey: ['vdb-stats', kind],
    queryFn: () => getVdbStats(kind),
    staleTime: Infinity
  })
}

// Fleet-wide fuel/CO2 rollup for the /fuel page — heavy-ish and online-only, like statsQuery (not in the offline cache).
export function fuelStatsQuery() {
  return queryOptions({
    queryKey: ['fuel-stats'],
    queryFn: getFuelStats,
    staleTime: Infinity
  })
}

// Fuel-class breakdown for the /fuel Powertrains panel — online-only, like fuelStatsQuery.
export function powertrainStatsQuery() {
  return queryOptions({
    queryKey: ['powertrain-stats'],
    queryFn: getPowertrainStats,
    staleTime: Infinity
  })
}

// Which catalog page a card's brand + model links to: online-only and stable until the next monthly rebuild.
export function catalogLookupQuery(brand: string, model: string) {
  return queryOptions({
    queryKey: ['catalog-lookup', brand, model],
    queryFn: () => getCatalogLookup(brand, model),
    staleTime: Infinity,
    retry: false
  })
}

// The `/cars` make index and one `/cars/:make` page: online-only like the model page; a 404 is final. All three catalog queries
// start from the data the API embedded in the page HTML (`initialData`, no skeleton, no fetch while it is fresh).
export function catalogMakesQuery() {
  return queryOptions({
    queryKey: ['catalog-makes'],
    queryFn: getCatalogMakes,
    initialData: embeddedCatalogMakes(),
    staleTime: Infinity
  })
}

export function catalogMakeQuery(make: string) {
  return queryOptions({
    queryKey: ['catalog-make', make],
    queryFn: () => getCatalogMake(make),
    initialData: embeddedCatalogMake(make),
    staleTime: Infinity,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2
  })
}

// Per make year counts of a catalog model, fetched once the model page shows generation chips: online-only, stable until the next rebuild.
export function catalogYearsQuery(make: string, model: string) {
  return queryOptions({
    queryKey: ['catalog-years', make, model],
    queryFn: () => getCatalogYears(make, model),
    staleTime: Infinity,
    retry: false
  })
}

// One catalog model (`/cars/:make/:model`): online-only (the page is a crawl target, not an offline feature). A 404 is final.
export function catalogModelQuery(make: string, model: string) {
  return queryOptions({
    queryKey: ['catalog-model', make, model],
    queryFn: () => getCatalogModel(make, model),
    initialData: embeddedCatalogModel(make, model),
    staleTime: Infinity,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2
  })
}

// Fleet-wide combined crash-rating rollup for the /safety page — online-only, like fuelStatsQuery.
export function safetyStatsQuery() {
  return queryOptions({
    queryKey: ['safety-stats'],
    queryFn: getSafetyStats,
    staleTime: Infinity
  })
}

// /road-safety page (Patrol Police crash aggregates): online-only, no offline group; the API caches like the stats rollups.
// `year` undefined = the API's default (latest full year); the response says which year it answered.
const roadSafetyQuery = <T>(name: string, fn: (year?: number) => Promise<T>, year?: number) =>
  queryOptions({
    queryKey: ['road-safety', name, year ?? null],
    queryFn: () => fn(year),
    staleTime: 60 * 60_000,
    placeholderData: keepPreviousData
  })

/** Live air-raid alerts, shared by every card. Refetches each minute only while the tab is visible; a failure (503 stale) leaves no data. */
export const alarmsQuery = () =>
  queryOptions({
    queryKey: ['alarms'],
    queryFn: getAlarms,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: false
  })

/** Yearly alert history: changes only on ingest, so an hour is fresh enough. */
export const alarmHistoryQuery = (year?: number) =>
  queryOptions({
    queryKey: ['alarms', 'history', year ?? null],
    queryFn: () => getAlarmHistory(year),
    staleTime: 60 * 60_000,
    placeholderData: keepPreviousData,
    retry: false
  })

/** Today's recorded alerts; refreshed each minute while the tab is visible. */
export const alarmStatsQuery = () =>
  queryOptions({
    queryKey: ['alarms', 'stats'],
    queryFn: getAlarmStats,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: false
  })

export const roadSafetyRegionsQuery = (year?: number) => roadSafetyQuery('regions', getRoadSafetyRegions, year)
export const roadSafetyRoadsQuery = (year?: number) => roadSafetyQuery('roads', getRoadSafetyRoads, year)
export const roadSafetyCausesQuery = (year?: number) => roadSafetyQuery('causes', getRoadSafetyCauses, year)
export const roadSafetyTimeQuery = (year?: number) => roadSafetyQuery('time', getRoadSafetyTime, year)

export const roadSafetyHazardsQuery = (opts: { year?: number; region?: string; kind?: string }) =>
  queryOptions({
    queryKey: ['road-safety', 'hazards', opts.year ?? null, opts.region ?? null, opts.kind ?? null],
    queryFn: () => getRoadSafetyHazards(opts),
    staleTime: 60 * 60_000,
    placeholderData: keepPreviousData
  })

// Static build asset, never changes at runtime — precached by the service worker, so try it even offline.
export function ukraineGeographyQuery() {
  return queryOptions({
    queryKey: ['ukraine-geography'],
    queryFn: getUkraineGeography,
    staleTime: Infinity,
    networkMode: 'offlineFirst'
  })
}

// Alarm-map shape layers: static build assets like the oblast file above.
export function alarmGeographyQuery(layer: 'oblasts' | 'raions' | 'hromadas', enabled = true) {
  return queryOptions({
    queryKey: ['alarm-geography', layer],
    queryFn: () => getAlarmGeography(layer),
    enabled,
    staleTime: Infinity,
    networkMode: 'offlineFirst'
  })
}

// Advanced-search brand autocomplete — ranked by distinctPlates, so a popular real spelling
// outranks the ~36k distinct ingest-noise variants.
export function brandSuggestionsQuery(q: string) {
  return queryOptions({ queryKey: ['search', 'brands', q], queryFn: () => suggestBrands(q) })
}

// Advanced-search body autocomplete — raw registry body values ranked by distinctPlates.
export function bodySuggestionsQuery(q: string) {
  return queryOptions({ queryKey: ['search', 'bodies', q], queryFn: () => suggestBodies(q) })
}

// Advanced-search registration-status options — ~190 operation codes with current vehicle counts (a rollup that changes only on re-ingest).
export function operationsQuery() {
  return queryOptions({ queryKey: ['search', 'operations'], queryFn: getOperations, staleTime: Infinity })
}

// Advanced-search model autocomplete — scoped to one brand when chosen, otherwise aggregated
// across all brands (same nameplate can appear under several).
export function modelSuggestionsQuery(brand: string | undefined, q: string) {
  return queryOptions({ queryKey: ['search', 'models', brand ?? '', q], queryFn: () => suggestModels(brand, q) })
}

// Advanced-search results — filtered, paginated `current_registration` rows.
export function vehicleSearchQuery(filters: VehicleSearchFilters) {
  return queryOptions({
    queryKey: [
      'search',
      'results',
      filters.brand,
      filters.model,
      filters.yearFrom,
      filters.yearTo,
      filters.fuel,
      filters.color,
      filters.kind,
      filters.purpose,
      filters.body,
      filters.region,
      filters.oper,
      filters.sort,
      filters.dir,
      filters.page,
      filters.pageSize
    ],
    queryFn: () => searchVehicles(filters)
  })
}

// Sketchfab 3D models of a brand/model — persisted reference data (pnpm ingest:sketchfab), changes only on a re-crawl.
export function models3dQuery(brand: string, model: string) {
  return queryOptions({
    queryKey: ['models3d', brand, model],
    queryFn: () => getModels3d(brand, model),
    staleTime: Infinity
  })
}

// 3DTuning "Customize in 3D" link of a brand/model/year/body - persisted index (pnpm ingest:3dtuning), changes only on a re-crawl.
export function tuningQuery(brand: string, model: string, year: number, body?: string | null) {
  return queryOptions({
    queryKey: ['tuning', brand, model, year, body ?? null],
    queryFn: () => getTuning(brand, model, year, body),
    staleTime: Infinity
  })
}

// Virtual showroom list and entries - persisted reference data (the four 360 / 3D / 3DTuning ingests), changes only on a re-crawl.
export function showroomQuery(q: string, kind: ShowroomFilter) {
  return infiniteQueryOptions({
    queryKey: ['showroom', q, kind],
    queryFn: ({ pageParam }) => getShowroom(q, kind, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, p) => sum + p.items.length, 0)
      return loaded < last.total ? loaded : undefined
    },
    staleTime: 3_600_000,
    // Switching a tab or typing keeps the previous cards on screen (dimmed) until the new ones arrive.
    placeholderData: keepPreviousData
  })
}

export function showroomDetailQuery(brand: string, model: string) {
  return queryOptions({
    queryKey: ['showroom-detail', brand, model],
    queryFn: () => getShowroomDetail(brand, model),
    staleTime: Infinity
  })
}

// CarShow360 360° galleries of a brand/model — persisted reference data (pnpm ingest:carshow360), changes only on a re-crawl.
export function models360Query(brand: string, model: string) {
  return queryOptions({
    queryKey: ['models360', brand, model],
    queryFn: () => getModels360(brand, model),
    staleTime: Infinity
  })
}

// infocar.ua catalog links (test drives + owner reviews) for a brand/model/year — persisted reference data
// (pnpm ingest:infocar), changes only on a re-crawl.
export function reviewsQuery(brand: string, model: string, year: number | null) {
  return queryOptions({
    queryKey: ['reviews', brand, model, year],
    queryFn: () => getReviews(brand, model, year),
    staleTime: Infinity
  })
}

// Auto-news changes hourly (pnpm ingest:news) — a short staleTime, and deliberately outside the persisted offline groups.
export function newsQuery(brand?: string, model?: string | null, year?: number | null, lang?: 'uk') {
  return queryOptions({
    queryKey: ['news', brand ?? null, model ?? null, year ?? null, lang ?? null],
    queryFn: () => getNews(brand, model, year, lang),
    staleTime: 10 * 60 * 1000
  })
}

// Channel uploads change a few times a day (pnpm ingest:social) — live data only, outside the persisted offline groups.
export function socialQuery(brand: string) {
  return queryOptions({
    queryKey: ['social', brand],
    queryFn: () => getSocial(brand),
    staleTime: 30 * 60 * 1000
  })
}

// Share prices move all day: live data only, outside the persisted offline groups.
export function stockQuery(brand: string, range: StockRange) {
  return queryOptions({
    queryKey: ['stock', brand, range],
    queryFn: () => getStock(brand, range),
    staleTime: 5 * 60 * 1000
  })
}

export function stockQuoteQuery(brand: string, symbol: string, range: StockRange) {
  return queryOptions({
    queryKey: ['stock-quote', brand, symbol, range],
    queryFn: () => getStockQuote(brand, symbol, range),
    staleTime: 5 * 60 * 1000
  })
}

export function stockNewsQuery(brand: string) {
  return queryOptions({
    queryKey: ['stock-news', brand],
    queryFn: () => getStockNews(brand),
    staleTime: 15 * 60 * 1000
  })
}

// The /news archive page: live data only (never in the persisted offline cache, never prefetched).
export function newsPageQuery(opts: {
  page: number
  sources: string[]
  q: string
  order: 'asc' | 'desc'
  lang?: 'uk'
}) {
  return queryOptions({
    queryKey: ['news-page', opts.page, [...opts.sources].sort(), opts.q, opts.order, opts.lang ?? null],
    queryFn: () => getNewsPage({ ...opts, pageSize: NEWS_PAGE_SIZE }),
    staleTime: 10 * 60 * 1000,
    placeholderData: previous => previous
  })
}

// Account state — first keys 'auth' / 'account' / 'admin' are not offline groups, so none of it is ever persisted.
export function authConfigQuery() {
  return queryOptions({ queryKey: ['auth', 'config'], queryFn: getAuthConfig, staleTime: Infinity })
}

export function sessionQuery() {
  return queryOptions({ queryKey: ['auth', 'session'], queryFn: getSession, staleTime: 5 * 60_000, retry: false })
}

export function signInMethodsQuery() {
  return queryOptions({ queryKey: ['auth', 'methods'], queryFn: getSignInMethods, staleTime: 60_000 })
}

export function sessionsListQuery() {
  return queryOptions({ queryKey: ['auth', 'sessions'], queryFn: getSessions, staleTime: 30_000 })
}

/** The signed-in user's active shared photo links. Online-only (the `account` key stays out of `offline-cache.ts`). */
export function myPhotoSharesQuery() {
  return queryOptions({ queryKey: ['account', 'shares'], queryFn: getMyShares, staleTime: 30_000 })
}

/** A shared photo link's metadata (viewer). A dead link answers 410 for good, so no retry. */
export function sharedPhotoQuery(token: string) {
  return queryOptions({
    queryKey: ['account', 'shared-photo', token],
    queryFn: () => getShare(token),
    retry: false,
    staleTime: 60_000
  })
}

/** Online-only and not in `OFFLINE_LIMITS`, so never persisted. A failed fetch just means no launcher. */
export function chatStatusQuery() {
  return queryOptions({
    queryKey: ['chat', 'status'],
    queryFn: ({ signal }) => getChatStatus(signal),
    staleTime: 5 * 60_000,
    retry: false
  })
}

export function featuresQuery() {
  return queryOptions({ queryKey: ['account', 'features'], queryFn: getFeatures, staleTime: 5 * 60_000 })
}

export function adminDigestQuery() {
  return queryOptions({ queryKey: ['admin', 'digest'], queryFn: getAdminDigest })
}

export function adminUsersQuery() {
  return queryOptions({ queryKey: ['admin', 'users'], queryFn: getAdminUsers })
}

export function adminStatsQuery() {
  return queryOptions({ queryKey: ['admin', 'stats'], queryFn: getAdminStats, staleTime: 60_000 })
}

export function adminLinksQuery() {
  return queryOptions({ queryKey: ['admin', 'links'], queryFn: getAdminLinks, staleTime: 60 * 60_000 })
}

export function adminServerQuery() {
  return queryOptions({
    queryKey: ['admin', 'server'],
    queryFn: getAdminServer,
    staleTime: 15_000,
    refetchInterval: 30_000
  })
}

/** Not offline-cached. `windowMs` = "the last N ms" resolved at fetch time, so the key stays stable between polls. */
export type AdminLogsParams = AdminLogsQueryInput & { windowMs?: number }

export function adminLogsRequest({ windowMs, ...query }: AdminLogsParams): AdminLogsQueryInput {
  return windowMs ? { ...query, from: new Date(Date.now() - windowMs).toISOString() } : query
}

export function adminLogsQuery(params: AdminLogsParams) {
  return queryOptions({
    queryKey: ['admin', 'logs', params],
    queryFn: () => getAdminLogs(adminLogsRequest(params)),
    staleTime: 0
  })
}

/** Admin Vectors tab: online-only, never offline-cached; a 400 / 503 is not retried. */
export type AdminVectorsParams = Parameters<typeof getAdminVectors>[0]

export function adminVectorsQuery(params: AdminVectorsParams) {
  return queryOptions({
    queryKey: ['admin', 'vectors', params],
    queryFn: () => getAdminVectors(params),
    staleTime: 60_000,
    retry: false
  })
}

export function adminVectorMissesQuery(query: Partial<AdminVectorMissesQuery> = {}) {
  return queryOptions({
    queryKey: ['admin', 'vector-misses', query],
    queryFn: () => getAdminVectorMisses(query),
    staleTime: 30_000
  })
}

export function adminChatQualityQuery(days: number) {
  return queryOptions({
    queryKey: ['admin', 'chat-quality', days],
    queryFn: () => getAdminChatQuality(days),
    staleTime: 30_000,
    retry: false
  })
}

export function adminAiUsageQuery(days: number) {
  return queryOptions({
    queryKey: ['admin', 'ai-usage', days],
    queryFn: () => getAdminAiUsage(days),
    staleTime: 30_000,
    retry: false
  })
}

export function adminLogContainersQuery() {
  return queryOptions({ queryKey: ['admin', 'log-containers'], queryFn: getAdminLogContainers, staleTime: 60_000 })
}

export function adminCloudflareQuery() {
  return queryOptions({ queryKey: ['admin', 'cloudflare'], queryFn: getAdminCloudflare, staleTime: 5 * 60_000 })
}

export function adminAnalyticsQuery() {
  return queryOptions({ queryKey: ['admin', 'analytics'], queryFn: getAdminAnalytics, staleTime: 5 * 60_000 })
}

// "Wanted for unlawful taking" check (pnpm ingest:wanted) — live data: online-only, never in the offline cache (no persisted group).
export function wantedQuery(plate: string | null, vin: string | null) {
  return queryOptions({
    queryKey: ['wanted', plate, vin],
    queryFn: () => getWanted(plate, vin),
    staleTime: 5 * 60_000
  })
}

/**
 * "Cars for sale" (CarAPIS, 100 requests a day on the API side): online-only, no offline group. The API caches ~3 days in
 * Postgres, so a long stale time here costs nothing; no retry (a 429 or an over-budget answer must not be hammered).
 */
export function marketQuery(make: string, model: string, kind: MarketKind) {
  return queryOptions({
    queryKey: ['market', kind, make, model],
    queryFn: () => getMarket(make, model, kind),
    staleTime: 30 * 60_000,
    retry: false
  })
}

/** One listing's modal detail; the API keeps it ~7 days. Same rules as `marketQuery`. */
export function marketDetailQuery(id: string) {
  return queryOptions({
    queryKey: ['market', 'detail', id],
    queryFn: () => getMarketDetail(id),
    staleTime: 60 * 60_000,
    retry: false
  })
}

// /wanted page aggregates — live data like wantedQuery (no offline group); the API caches 10 min.
export function wantedStatsQuery() {
  return queryOptions({ queryKey: ['wanted', 'stats'], queryFn: getWantedStats, staleTime: 5 * 60_000 })
}

// Theft rate of one catalog model: a weekly rollup, live data like wantedStatsQuery (online-only, no offline group).
export function theftQuery(make: string, model: string) {
  return queryOptions({
    queryKey: ['wanted', 'theft', make, model],
    queryFn: () => getTheft(make, model),
    staleTime: 60 * 60_000,
    retry: false
  })
}

export function contactConfigQuery() {
  return queryOptions({ queryKey: ['contact', 'config'], queryFn: getContactConfig, staleTime: 5 * 60_000 })
}

// Ukrainian (SETAM) auction lots for a plate / VIN (pnpm ingest:auctions) - live data like wantedQuery: online-only, no offline group.
export function auctionLotsQuery(plate: string | null, vin: string | null) {
  return queryOptions({
    queryKey: ['auction-lots', plate, vin],
    queryFn: () => getAuctionLots(plate, vin),
    staleTime: 5 * 60_000
  })
}

// /auctions page aggregates and lot list: live data like wantedStatsQuery (online-only, no offline group); the API caches stats 10 min.
export function auctionStatsQuery() {
  return queryOptions({ queryKey: ['auction-stats'], queryFn: getAuctionStats, staleTime: 5 * 60_000 })
}

export function auctionListQuery(query: AuctionListQuery) {
  return queryOptions({
    queryKey: ['auction-list', query],
    queryFn: () => getAuctionList(query),
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData
  })
}

/** War-loss totals: one row a day, so an hour is fresh enough. A 404 (nothing stored) hides the section. */
export const lossesQuery = () =>
  queryOptions({ queryKey: ['losses'], queryFn: getLosses, staleTime: 60 * 60_000, retry: false })

/** DREAM recovery summary: changes once a day. A 404 (nothing stored) hides the view. */
export const dreamSummaryQuery = () =>
  queryOptions({ queryKey: ['dream', 'summary'], queryFn: getDreamSummary, staleTime: 60 * 60_000, retry: false })

/** One loss category over time (~1,700 points); changes once a day. */
export const lossesHistoryQuery = (category: LossCategory, enabled = true) =>
  queryOptions({
    enabled,
    queryKey: ['losses', 'history', category],
    queryFn: () => getLossesHistory(category),
    staleTime: 60 * 60_000,
    retry: false
  })

/** Whether to show microphones. The API route is `no-store`, so the answer is kept here for a while. */
export function speechStatusQuery() {
  return queryOptions({
    queryKey: ['speech-status'],
    queryFn: getSpeechStatus,
    staleTime: 5 * 60_000,
    retry: false
  })
}
