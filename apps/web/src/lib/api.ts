import {
  alarmHistoryResponseSchema,
  chatStatusSchema,
  alarmStatsResponseSchema,
  alarmsResponseSchema,
  dreamSummaryResponseSchema,
  lossesHistoryResponseSchema,
  lossesResponseSchema,
  createShareResponseSchema,
  mySharesResponseSchema,
  retouchShareResponseSchema,
  shareMetaResponseSchema,
  catalogLookupSchema,
  catalogMakeSchema,
  catalogMakesSchema,
  catalogModelSchema,
  catalogYearStatsSchema,
  adminAnalyticsResponseSchema,
  adminCloudflareResponseSchema,
  adminLinksResponseSchema,
  adminLogContainersResponseSchema,
  adminLogsResponseSchema,
  adminServerResponseSchema,
  adminAiUsageResponseSchema,
  adminChatQualityResponseSchema,
  ADMIN_AI_USAGE_PATH,
  ADMIN_CHAT_QUALITY_PATH,
  adminVectorMissesResponseSchema,
  adminVectorsResponseSchema,
  ADMIN_VECTOR_MISSES_PATH,
  ADMIN_VECTOR_MISS_LABELS_PATH,
  ADMIN_VECTOR_MISS_PROMOTE_PATH,
  adminMissUpdateResponseSchema,
  ADMIN_VECTORS_PATH,
  adminStatsResponseSchema,
  adminDigestStatusSchema,
  adminDigestTestResponseSchema,
  adminUsersResponseSchema,
  authConfigResponseSchema,
  contactConfigSchema,
  REAUTH_REQUIRED,
  emailStartResponseSchema,
  reauthResponseSchema,
  sessionsResponseSchema,
  signInMethodsResponseSchema,
  featuresResponseSchema,
  sessionResponseSchema,
  settingsResponseSchema,
  syncResponseSchema,
  bodySuggestionsResponseSchema,
  operSuggestionsResponseSchema,
  brandSuggestionsResponseSchema,
  cardBundleResponseSchema,
  cncapRatingsResponseSchema,
  dataStatusResponseSchema,
  dataVersionResponseSchema,
  euroNcapRatingsResponseSchema,
  fiOverviewSchema,
  fiStatsResponseSchema,
  fuelRealOverviewSchema,
  fuelRealYearsResponseSchema,
  fuelEconomyWithRealResponseSchema,
  fxResponseSchema,
  caRecallsResponseSchema,
  auctionResponseSchema,
  auctionListResponseSchema,
  auctionStatsResponseSchema,
  wantedResponseSchema,
  wantedStatsResponseSchema,
  marketResponseSchema,
  marketDetailSchema,
  generationGrowthResponseSchema,
  generationsResponseSchema,
  wikiSpecsResponseSchema,
  nhtsaComplaintsResponseSchema,
  nhtsaRecallsResponseSchema,
  motResponseSchema,
  openEvResponseSchema,
  rdwRecallsResponseSchema,
  rdwResponseSchema,
  brandPronunciationSchema,
  originResponseSchema,
  vdbResponseSchema,
  vdbStatsResponseSchema,
  fuelStatsResponseSchema,
  powertrainStatsResponseSchema,
  safetyStatsResponseSchema,
  roadSafetyCausesResponseSchema,
  roadSafetyHazardsResponseSchema,
  roadSafetyRegionsResponseSchema,
  roadSafetyRoadsResponseSchema,
  roadSafetyTimeResponseSchema,
  iihsRatingsResponseSchema,
  jncapRatingsResponseSchema,
  models3dResponseSchema,
  tuningResponseSchema,
  showroomDetailSchema,
  showroomListSchema,
  models360ResponseSchema,
  kncapRatingsResponseSchema,
  modelSuggestionsResponseSchema,
  plateHistoryResponseSchema,
  plateLookupResponseSchema,
  vinFlagsFieldSchema,
  vinPatternFieldSchema,
  vinFlagsStatsResponseSchema,
  photoModelsResponseSchema,
  plateRecognizeResponseSchema,
  photoVehiclesSchema,
  vinRecognizeResponseSchema,
  newsFeedResponseSchema,
  newsFeedPageResponseSchema,
  socialResponseSchema,
  stockResponseSchema,
  stockQuoteResponseSchema,
  stockNewsResponseSchema,
  reviewsResponseSchema,
  safetyRatingsResponseSchema,
  searchResponseSchema,
  statsFieldResponseSchema,
  statsResponseSchema,
  statsTopResponseSchema,
  distributionResponseSchema,
  evStatsResponseSchema,
  importsStatsResponseSchema,
  monthlyStatsResponseSchema,
  auctionPricesResponseSchema,
  ownershipResponseSchema,
  theftResponseSchema,
  originStatsResponseSchema,
  regionBrandStatsResponseSchema,
  regionFacetStatsResponseSchema,
  raionStatsResponseSchema,
  brandStatsResponseSchema,
  sizeModelsResponseSchema,
  vehiclePhotosResponseSchema,
  vinDecodeResponseSchema,
  wikiImageResponseSchema,
  wikiPhotosResponseSchema,
  wikiRecolorResponseSchema,
  wikiInfoResponseSchema,
  SEMANTIC_SEARCH_PATH,
  semanticSearchResponseSchema,
  SIMILAR_MODELS_PATH,
  similarModelsResponseSchema,
  drainNdjson,
  parsePhotoStreamLine,
  speechStatusSchema,
  transcribeResponseSchema
} from '@carplates/shared'
import type {
  ChatFeedback,
  ChatStatus,
  AlarmHistoryResponse,
  AlarmStatsResponse,
  AlarmsResponse,
  PhotoVehicle,
  DreamSummaryResponse,
  LossCategory,
  LossesHistoryResponse,
  LossesResponse,
  CreateShareResponse,
  MarketDetail,
  MarketKind,
  MarketResponse,
  MySharesResponse,
  RetouchShareResponse,
  RetouchStroke,
  ShareMetaResponse,
  CatalogLookup,
  CatalogMake,
  CatalogMakes,
  CatalogModel,
  CatalogYearStats,
  AdminAnalyticsResponse,
  AdminCloudflareResponse,
  AdminLinksResponse,
  AdminLogContainersResponse,
  AdminLogsQueryInput,
  AdminLogsResponse,
  AdminServerResponse,
  AdminMissLabelsRequest,
  AdminMissPromoteRequest,
  AdminMissUpdateResponse,
  AdminVectorMissesQuery,
  AdminVectorMissesResponse,
  AdminVectorsQuery,
  AdminAiUsageResponse,
  AdminChatQualityResponse,
  AdminVectorsResponse,
  AdminStatsResponse,
  AdminDigestStatus,
  AdminUsersResponse,
  AuthConfigResponse,
  ContactConfig,
  ContactRequest,
  ContactStartRequest,
  FeaturesResponse,
  FeaturesUpdateRequest,
  SessionResponse,
  SettingsResponse,
  SettingsUpdateRequest,
  SyncRequest,
  SyncResponse,
  TelegramSignInRequest,
  EmailLinkVerifyRequest,
  EmailStartRequest,
  EmailStartResponse,
  EmailVerifyRequest,
  LinkableProvider,
  ReauthEmailStartRequest,
  ReauthResponse,
  SessionsResponse,
  SetEmailStartRequest,
  SignInMethodsResponse,
  BodySuggestionsResponse,
  OperSuggestionsResponse,
  BrandSuggestionsResponse,
  CardBundleResponse,
  CncapRatingsResponse,
  EuroNcapRatingsResponse,
  FiOverview,
  FiStatsResponse,
  FuelRealOverview,
  FuelRealYearsResponse,
  FuelEconomyWithRealResponse,
  FxResponse,
  CaRecallsResponse,
  AuctionResponse,
  AuctionListQuery,
  AuctionListResponse,
  AuctionStatsResponse,
  WantedResponse,
  WantedStatsResponse,
  GenerationGrowthResponse,
  GenerationsResponse,
  WikiSpecsResponse,
  NhtsaComplaintsResponse,
  NhtsaRecallsResponse,
  MotFuelHint,
  MotResponse,
  OpenEvResponse,
  RdwRecallsResponse,
  RdwResponse,
  BrandPronunciation,
  OriginResponse,
  VdbResponse,
  VdbStatsResponse,
  VdbVehicleClass,
  Models3dResponse,
  TuningResponse,
  ShowroomDetail,
  ShowroomFilter,
  ShowroomList,
  Models360Response,
  NewsFeedPageResponse,
  NewsFeedResponse,
  SocialResponse,
  StockNewsResponse,
  StockRange,
  StockQuoteResponse,
  StockResponse,
  ReviewsResponse,
  FuelStatsResponse,
  PowertrainStatsResponse,
  SafetyStatsResponse,
  RoadSafetyCausesResponse,
  RoadSafetyHazardsResponse,
  RoadSafetyRegionsResponse,
  RoadSafetyRoadsResponse,
  RoadSafetyTimeResponse,
  IihsRatingsResponse,
  JncapRatingsResponse,
  KncapRatingsResponse,
  ModelSuggestionsResponse,
  PlateHistoryResponse,
  PlateLookupResponse,
  PhotoModelsResponse,
  PlateRecognizeResponse,
  VinRecognizeResponse,
  SafetyRatingsResponse,
  SearchResponse,
  StatsFieldDimension,
  StatsFieldResponse,
  StatsResponse,
  DataStatusResponse,
  StatsTopResponse,
  DistributionResponse,
  EvStatsResponse,
  ImportsStatsResponse,
  MonthlyStatsResponse,
  AuctionPricesResponse,
  OwnershipResponse,
  TheftResponse,
  VinFlagsField,
  VinPatternField,
  VinFlagsStatsResponse,
  OriginStatsResponse,
  RegionBrandStatsResponse,
  RegionFacetStatsResponse,
  RaionStatsResponse,
  BrandStatsResponse,
  SizeModelsResponse,
  VehicleColor,
  SearchSortDir,
  SearchSortKey,
  VehicleFuel,
  VehicleKind,
  VehiclePurpose,
  VehiclePhotosResponse,
  VinDecodeResponse,
  WikiImageResponse,
  WikiInfo,
  WikiPhotosResponse,
  WikiRecolorResponse,
  SemanticLang,
  SemanticSearchResponse,
  SemanticSource,
  SimilarModelsResponse,
  PhotoServerStep,
  PhotoStreamEvent,
  SpeechLang,
  SpeechStatus,
  TranscribeResponse
} from '@carplates/shared'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { z } from 'zod'

const BASE = import.meta.env.VITE_API_BASE ?? ''

export type UkraineRegionProperties = { shapeISO: string; shapeName: string }
export type UkraineRegionFeature = Feature<Geometry, UkraineRegionProperties>
export type UkraineGeography = FeatureCollection<Geometry, UkraineRegionProperties>

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** The Strapi admin (separate host, behind Cloudflare Access); linked from the /admin page, same tab. In dev: the local Strapi (`pnpm dev:cms`, port 1337). */
export const CMS_ADMIN_URL = import.meta.env.DEV ? 'http://localhost:1337/admin' : 'https://cms.carsua.app/admin'

/** The Next admin console (apps/console, its own Google sign-in); linked from the /admin page, same tab. In dev: `pnpm --filter @carplates/console dev` (port 3200). */
export const CONSOLE_URL = import.meta.env.DEV ? 'http://localhost:3200/' : 'https://console.carsua.app/'

/** The admin of the WordPress demo site (partner plugin, behind Cloudflare Access); linked from the /admin page, same tab. In dev: the local demo WordPress (`pnpm local:wp`, port 9410). */
export const WP_ADMIN_URL = import.meta.env.DEV ? 'http://localhost:9410/wp-admin/' : 'https://wp.carsua.app/wp-admin/'

/** The Astro landing (apps/landing, Cloudflare Pages); linked from the /admin page, same tab. In dev: `pnpm dev:landing` (port 4321). */
export const LANDING_URL = import.meta.env.DEV ? 'http://localhost:4321/' : 'https://data.carsua.app/'

/** A 429 from the per-IP throttle (the UI says "wait about 30 s"; the same check serves the chat `rate` error). */
export const isRateLimited = (err: unknown): boolean => err instanceof ApiError && err.status === 429

/** The reverse proxy's answer while the API is restarting or in planned maintenance (infra/Caddyfile `handle_errors`). */
const maintenanceBodySchema = z.object({
  status: z.literal('maintenance'),
  retryAfter: z.number().positive().optional()
})

export class MaintenanceError extends ApiError {
  constructor(readonly retryAfterSeconds: number | undefined) {
    super(503, 'maintenance')
    this.name = 'MaintenanceError'
  }
}

async function unwrap(res: Response): Promise<unknown> {
  return unwrapBody(res.status, res.statusText, await res.json().catch(() => null))
}

const isNdjson = (xhr: XMLHttpRequest): boolean => (xhr.getResponseHeader('content-type') ?? '').includes('ndjson')

/** The shared status / body mapping of `unwrap` (fetch) and `xhrPost` (upload progress). */
function unwrapBody(status: number, statusText: string, body: unknown): unknown {
  if (status === 503) {
    const maintenance = maintenanceBodySchema.safeParse(body)
    if (maintenance.success) throw new MaintenanceError(maintenance.data.retryAfter)
  }
  if (status < 200 || status >= 300) {
    const message =
      body && typeof body === 'object' && 'message' in body
        ? String((body as { message: unknown }).message)
        : statusText
    throw new ApiError(status, message)
  }
  return body
}

/**
 * POST of one image as multipart, through XHR because `fetch` has no upload progress. Same `ApiError` / maintenance
 * mapping and `AbortSignal` as the fetch calls; `onUpload` gets 0-100 while the body goes out.
 * With `onStep` the call asks for `?progress=1` and reads the NDJSON answer while it arrives (an XHR `responseText` grows
 * during the download, so no `fetch` stream is needed): each step goes to `onStep`, the `result` line resolves. An older
 * server that ignores `progress` answers plain JSON, which still works.
 */
function xhrPostImage(
  path: string,
  file: File,
  signal?: AbortSignal,
  onUpload?: (pct: number) => void,
  onStep?: (step: PhotoServerStep) => void
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const xhr = new XMLHttpRequest()
    const onAbort = (): void => xhr.abort()
    const done = (): void => signal?.removeEventListener('abort', onAbort)
    xhr.open('POST', `${BASE}${path}${onStep ? '?progress=1' : ''}`)
    xhr.setRequestHeader('accept', onStep ? 'application/x-ndjson, application/json' : 'application/json')
    xhr.responseType = 'text'
    xhr.upload.onprogress = (e): void => {
      if (e.lengthComputable && e.total > 0) onUpload?.((e.loaded / e.total) * 100)
    }
    xhr.upload.onload = (): void => onUpload?.(100)
    // The stream: `outcome` is the `result` / `error` line once it has arrived.
    let offset = 0
    let outcome: PhotoStreamEvent | undefined
    const drain = (final: boolean): void => {
      const next = drainNdjson(xhr.responseText, offset, final)
      offset = next.offset
      for (const line of next.lines) {
        const event = parsePhotoStreamLine(line)
        if (event?.type === 'step') onStep?.(event.step)
        else if (event) outcome = event
      }
    }
    xhr.onprogress = (): void => {
      if (onStep && xhr.status >= 200 && xhr.status < 300 && isNdjson(xhr)) drain(false)
    }
    xhr.onload = (): void => {
      done()
      if (onStep && xhr.status >= 200 && xhr.status < 300 && isNdjson(xhr)) {
        drain(true)
        try {
          if (outcome?.type === 'result') resolve(outcome.data)
          else if (outcome?.type === 'error')
            resolve(unwrapBody(outcome.status, outcome.message, { message: outcome.message }))
          else reject(new TypeError('Incomplete response'))
        } catch (error) {
          reject(error)
        }
        return
      }
      const body = ((): unknown => {
        try {
          return JSON.parse(xhr.responseText)
        } catch {
          return null
        }
      })()
      try {
        resolve(unwrapBody(xhr.status, xhr.statusText, body))
      } catch (error) {
        reject(error)
      }
    }
    xhr.onerror = (): void => {
      done()
      reject(new TypeError('Network error'))
    }
    xhr.onabort = (): void => {
      done()
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    const form = new FormData()
    form.append('image', file)
    xhr.send(form)
  })
}

async function getJson(path: string, signal?: AbortSignal): Promise<unknown> {
  return unwrap(await fetch(`${BASE}${path}`, { headers: { accept: 'application/json' }, signal }))
}

/** Account calls carry the httpOnly session cookie even when VITE_API_BASE points at another origin. */
async function sendJson(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<unknown> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (body !== undefined) headers['content-type'] = 'application/json'
  return unwrap(
    await fetch(`${BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  )
}

/** The lookup plus the VIN flags, read apart from `schemas.ts` (editing that discards offline data): an old payload has none. */
export async function lookupPlate(plate: string): Promise<PlateLookupResponse & VinFlagsField> {
  const body = await getJson(`/api/plate/${encodeURIComponent(plate)}`)
  return {
    ...plateLookupResponseSchema.parse(body),
    vinFlags: vinFlagsFieldSchema.safeParse(body).data?.vinFlags ?? null
  }
}

/** The above-the-fold reference data of a plate's card in one answer (see `cardBundleResponseSchema`); asked alongside the plate lookup. */
export async function getCardBundle(plate: string, signal?: AbortSignal): Promise<CardBundleResponse> {
  return cardBundleResponseSchema.parse(await getJson(`/api/card/${encodeURIComponent(plate)}`, signal))
}

export async function plateHistory(plate: string): Promise<PlateHistoryResponse> {
  return plateHistoryResponseSchema.parse(await getJson(`/api/plate/${encodeURIComponent(plate)}/history`))
}

export async function decodeVin(vin: string): Promise<VinDecodeResponse & VinFlagsField & VinPatternField> {
  const body = await getJson(`/api/vin/${encodeURIComponent(vin)}`)
  return {
    ...vinDecodeResponseSchema.parse(body),
    vinFlags: vinFlagsFieldSchema.safeParse(body).data?.vinFlags ?? null,
    vinPattern: vinPatternFieldSchema.safeParse(body).data?.vinPattern ?? null
  }
}

/** VIN consistency flag totals for /stats (counts only). */
export async function getVinFlagTotals(): Promise<VinFlagsStatsResponse> {
  return vinFlagsStatsResponseSchema.parse(await getJson('/api/stats/vin-flags'))
}

export async function getDataStatus(): Promise<DataStatusResponse> {
  return dataStatusResponseSchema.parse(await getJson('/api/data-status'))
}

export async function getStats(): Promise<StatsResponse> {
  return statsResponseSchema.parse(await getJson('/api/stats'))
}

export async function getStatsDistribution(): Promise<DistributionResponse> {
  return distributionResponseSchema.parse(await getJson('/api/stats/distribution'))
}

export async function getSizeModels(): Promise<SizeModelsResponse> {
  return sizeModelsResponseSchema.parse(await getJson('/api/stats/size-models'))
}

export async function getRegionBrandStats(): Promise<RegionBrandStatsResponse> {
  return regionBrandStatsResponseSchema.parse(await getJson('/api/stats/region-brands'))
}

export async function getBrandStats(): Promise<BrandStatsResponse> {
  return brandStatsResponseSchema.parse(await getJson('/api/stats/brands'))
}

export async function getRegionFacetStats(): Promise<RegionFacetStatsResponse> {
  return regionFacetStatsResponseSchema.parse(await getJson('/api/stats/region-facets'))
}

export async function getRaionStats(): Promise<RaionStatsResponse> {
  return raionStatsResponseSchema.parse(await getJson('/api/stats/raions'))
}

export async function getEvStats(): Promise<EvStatsResponse> {
  return evStatsResponseSchema.parse(await getJson('/api/stats/ev'))
}

export async function getImportsStats(): Promise<ImportsStatsResponse> {
  return importsStatsResponseSchema.parse(await getJson('/api/stats/imports'))
}

export async function getMonthlyStats(): Promise<MonthlyStatsResponse> {
  return monthlyStatsResponseSchema.parse(await getJson('/api/stats/monthly'))
}

/** Owner holding time: all models, plus one catalog model when both slugs are given (`/api/stats/ownership`). */
export async function getOwnershipStats(make?: string, model?: string): Promise<OwnershipResponse> {
  const query = make && model ? `?${new URLSearchParams({ make, model })}` : ''
  return ownershipResponseSchema.parse(await getJson(`/api/stats/ownership${query}`))
}

/** What sold lots of both sources fetched in UAH by age: every car, or one catalog model when both slugs are given (`/api/auctions/prices`). */
export async function getAuctionPrices(make?: string, model?: string, source?: string): Promise<AuctionPricesResponse> {
  const params = new URLSearchParams()
  if (make && model) {
    params.set('make', make)
    params.set('model', model)
  }
  if (source) params.set('source', source)
  const query = params.size > 0 ? `?${params}` : ''
  return auctionPricesResponseSchema.parse(await getJson(`/api/auctions/prices${query}`))
}

/** How a make is said and written in ua / ru / en (`/api/brands/:slug/pronunciation`). A 404 means the make has none. */
export async function getBrandPronunciation(slug: string): Promise<BrandPronunciation> {
  return brandPronunciationSchema.parse(await getJson(`/api/brands/${encodeURIComponent(slug)}/pronunciation`))
}

export async function getOriginStats(): Promise<OriginStatsResponse> {
  return originStatsResponseSchema.parse(await getJson('/api/stats/origin'))
}

export async function getStatsTop(): Promise<StatsTopResponse> {
  return statsTopResponseSchema.parse(await getJson('/api/stats/top'))
}

export async function getStatsField(dimension: StatsFieldDimension): Promise<StatsFieldResponse> {
  return statsFieldResponseSchema.parse(await getJson(`/api/stats/field/${dimension}`))
}

export async function getDataVersion(): Promise<string> {
  return dataVersionResponseSchema.parse(await getJson('/api/stats/version')).dataVersion
}

export async function getVehiclePhotos(
  brand: string,
  model: string,
  year: number | null
): Promise<VehiclePhotosResponse> {
  const params = new URLSearchParams()
  if (brand) params.set('brand', brand)
  if (model) params.set('model', model)
  if (year != null) params.set('year', String(year))
  return vehiclePhotosResponseSchema.parse(await getJson(`/api/photos?${params.toString()}`))
}

export async function getWikiImage(
  brand: string,
  model: string,
  year: number | null,
  yearOnly = false,
  yearBack = 0,
  refresh = false
): Promise<WikiImageResponse> {
  const params = new URLSearchParams()
  if (refresh) params.set('refresh', 'true')
  if (yearOnly) params.set('yearOnly', 'true')
  if (yearOnly && yearBack) params.set('yearBack', String(yearBack))
  if (brand) params.set('brand', brand)
  if (model) params.set('model', model)
  if (year != null) params.set('year', String(year))
  return wikiImageResponseSchema.parse(await getJson(`/api/wiki/image?${params.toString()}`))
}

/** Paint scan of the stored hero photo (colour filter); `recolor` is null when none. Stored rows only, no Wikimedia call server-side. */
export async function getWikiRecolor(brand: string, model: string, year: number | null): Promise<WikiRecolorResponse> {
  const params = new URLSearchParams()
  if (brand) params.set('brand', brand)
  if (model) params.set('model', model)
  if (year != null) params.set('year', String(year))
  return wikiRecolorResponseSchema.parse(await getJson(`/api/wiki/recolor?${params.toString()}`))
}

/** Extra Commons photos of the model, best first (a photo whose paint already matches `color` leads); empty when the model is not scanned. */
export async function getWikiPhotos(
  brand: string,
  model: string,
  year: number | null,
  color: string | null
): Promise<WikiPhotosResponse> {
  const params = new URLSearchParams({ brand, model })
  if (year != null) params.set('year', String(year))
  if (color) params.set('color', color)
  return wikiPhotosResponseSchema.parse(await getJson(`/api/wiki/photos?${params.toString()}`))
}

/** The mask of the colour filter: RGBA webp (RGB shading, A paint weight) decoded to raw bytes. Same origin as the API, so no CORS taint. */
export async function getWikiPaintMask(maskUrl: string): Promise<{ w: number; h: number; data: Uint8ClampedArray }> {
  const res = await fetch(`${BASE}${maskUrl}`)
  if (!res.ok) throw new Error(`mask ${res.status}`)
  const bitmap = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no 2d context')
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return { w: canvas.width, h: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data }
}

export async function getWikiInfo(brand: string, model: string, lang: string, year: number | null): Promise<WikiInfo> {
  const params = new URLSearchParams({ lang })
  if (brand) params.set('brand', brand)
  if (model) params.set('model', model)
  if (year != null) params.set('year', String(year))
  return wikiInfoResponseSchema.parse(await getJson(`/api/wiki?${params.toString()}`))
}

export async function getSafetyRatings(make: string, model: string, year: number): Promise<SafetyRatingsResponse> {
  const params = new URLSearchParams({ make, model, year: String(year) })
  return safetyRatingsResponseSchema.parse(await getJson(`/api/safety?${params.toString()}`))
}

// Persisted (scraped), not proxied live — see apps/api/src/safety/euroncap.service.ts.
export async function getEuroNcapRatings(make: string, model: string, year: number): Promise<EuroNcapRatingsResponse> {
  const params = new URLSearchParams({ make, model, year: String(year) })
  return euroNcapRatingsResponseSchema.parse(await getJson(`/api/safety/euroncap?${params.toString()}`))
}

// Persisted (scraped), not proxied live — see apps/api/src/safety/jncap.service.ts.
export async function getJncapRatings(make: string, model: string, year: number): Promise<JncapRatingsResponse> {
  const params = new URLSearchParams({ make, model, year: String(year) })
  return jncapRatingsResponseSchema.parse(await getJson(`/api/safety/jncap?${params.toString()}`))
}

// Persisted (scraped), not proxied live — see apps/api/src/safety/cncap.service.ts.
export async function getCncapRatings(make: string, model: string, year: number): Promise<CncapRatingsResponse> {
  const params = new URLSearchParams({ make, model, year: String(year) })
  return cncapRatingsResponseSchema.parse(await getJson(`/api/safety/cncap?${params.toString()}`))
}

export async function getKncapRatings(make: string, model: string, year: number): Promise<KncapRatingsResponse> {
  const params = new URLSearchParams({ make, model, year: String(year) })
  return kncapRatingsResponseSchema.parse(await getJson(`/api/safety/kncap?${params.toString()}`))
}

export async function getIihsRatings(make: string, model: string, year: number): Promise<IihsRatingsResponse> {
  const params = new URLSearchParams({ make, model, year: String(year) })
  return iihsRatingsResponseSchema.parse(await getJson(`/api/safety/iihs?${params.toString()}`))
}

export async function getVdb(brand: string, model: string, kind?: string | null): Promise<VdbResponse> {
  const params = new URLSearchParams({ brand, model })
  if (kind) params.set('kind', kind)
  return vdbResponseSchema.parse(await getJson(`/api/vdb?${params.toString()}`))
}

export type OriginParams = {
  brand: string
  model?: string | null
  year?: number | null
  vin?: string | null
  /** ISO 3166-1 alpha-2 of the NHTSA plant country. */
  plantCountry?: string | null
  plantCity?: string | null
}

export async function getOrigin(p: OriginParams): Promise<OriginResponse> {
  const params = new URLSearchParams({ brand: p.brand })
  if (p.model) params.set('model', p.model)
  if (p.year) params.set('year', String(p.year))
  if (p.vin) params.set('vin', p.vin)
  if (p.plantCountry) params.set('plantCountry', p.plantCountry)
  if (p.plantCity) params.set('plantCity', p.plantCity)
  return originResponseSchema.parse(await getJson(`/api/origin?${params.toString()}`))
}

export async function getRdw(brand: string, model: string, year: number, kind?: string | null): Promise<RdwResponse> {
  const params = new URLSearchParams({ brand, model, year: String(year) })
  if (kind) params.set('kind', kind)
  return rdwResponseSchema.parse(await getJson(`/api/rdw?${params.toString()}`))
}

/** Fleet-level Finnish roll-ups (age, fuel mix by first-use year, longest-living ranking); online-only. */
export async function getFiOverview(): Promise<FiOverview> {
  return fiOverviewSchema.parse(await getJson('/api/fi-stats/overview'))
}

/** OBFCM real-world fuel of one model by registration year (catalog table); online-only. */
export async function getFuelRealYears(make: string, model: string): Promise<FuelRealYearsResponse> {
  const params = new URLSearchParams({ make, model })
  return fuelRealYearsResponseSchema.parse(await getJson(`/api/fuel/real-world?${params.toString()}`))
}

/** OBFCM roll-ups (gap by fuel and brand, thirsty / frugal boards, PHEV electric share); online-only. */
export async function getFuelRealOverview(): Promise<FuelRealOverview> {
  return fuelRealOverviewSchema.parse(await getJson('/api/fuel/real-world/overview'))
}

export async function getFiStats(
  brand: string,
  model: string,
  year: number,
  fuel?: string | null,
  kind?: string | null
): Promise<FiStatsResponse> {
  const params = new URLSearchParams({ brand, model, year: String(year) })
  if (fuel) params.set('fuel', fuel)
  if (kind) params.set('kind', kind)
  return fiStatsResponseSchema.parse(await getJson(`/api/fi-stats?${params.toString()}`))
}

export async function getRdwRecalls(brand: string, model: string): Promise<RdwRecallsResponse> {
  const params = new URLSearchParams({ brand, model })
  return rdwRecallsResponseSchema.parse(await getJson(`/api/rdw/recalls?${params.toString()}`))
}

export async function getCaRecalls(brand: string, model: string, year: number): Promise<CaRecallsResponse> {
  const params = new URLSearchParams({ brand, model, year: String(year) })
  return caRecallsResponseSchema.parse(await getJson(`/api/ca/recalls?${params.toString()}`))
}

export async function getGenerations(brand: string, model: string, year: number): Promise<GenerationsResponse> {
  const params = new URLSearchParams({ brand, model, year: String(year) })
  return generationsResponseSchema.parse(await getJson(`/api/generations?${params.toString()}`))
}

export async function getGenerationGrowth(brand: string, model: string): Promise<GenerationGrowthResponse> {
  const params = new URLSearchParams({ brand, model })
  return generationGrowthResponseSchema.parse(await getJson(`/api/generations/growth?${params.toString()}`))
}

export async function getWikiSpecs(brand: string, model: string, year: number): Promise<WikiSpecsResponse> {
  const params = new URLSearchParams({ brand, model, year: String(year) })
  return wikiSpecsResponseSchema.parse(await getJson(`/api/wikispecs?${params.toString()}`))
}

export async function getNhtsaRecalls(make: string, model: string, year: number): Promise<NhtsaRecallsResponse> {
  const params = new URLSearchParams({ make, model, year: String(year) })
  return nhtsaRecallsResponseSchema.parse(await getJson(`/api/nhtsa/recalls?${params.toString()}`))
}

export async function getNhtsaComplaints(make: string, model: string, year: number): Promise<NhtsaComplaintsResponse> {
  const params = new URLSearchParams({ make, model, year: String(year) })
  return nhtsaComplaintsResponseSchema.parse(await getJson(`/api/nhtsa/complaints?${params.toString()}`))
}

export async function getOpenEv(brand: string, model: string): Promise<OpenEvResponse> {
  const params = new URLSearchParams({ brand, model })
  return openEvResponseSchema.parse(await getJson(`/api/ev?${params.toString()}`))
}

export async function getMot(
  brand: string,
  model: string,
  year: number,
  kind?: string | null,
  fuel?: MotFuelHint
): Promise<MotResponse> {
  const params = new URLSearchParams({ brand, model, year: String(year) })
  if (kind) params.set('kind', kind)
  if (fuel) params.set('fuel', fuel)
  return motResponseSchema.parse(await getJson(`/api/mot?${params.toString()}`))
}

export async function getFx(): Promise<FxResponse> {
  return fxResponseSchema.parse(await getJson('/api/fx'))
}

export async function getVdbStats(kind: VdbVehicleClass = 'car'): Promise<VdbStatsResponse> {
  return vdbStatsResponseSchema.parse(await getJson(`/api/vdb/stats?kind=${kind}`))
}

export type FuelEconomyParams = {
  make: string
  model: string
  year: number
  fuel?: string | null
  capacity?: number | null
}

export async function getFuelEconomy({
  make,
  model,
  year,
  fuel,
  capacity
}: FuelEconomyParams): Promise<FuelEconomyWithRealResponse> {
  const params = new URLSearchParams({ make, model, year: String(year) })
  if (fuel) params.set('fuel', fuel)
  if (capacity) params.set('capacity', String(capacity))
  return fuelEconomyWithRealResponseSchema.parse(await getJson(`/api/fuel?${params.toString()}`))
}

/** Free-text search over the vector index; online-only. 503 = the embedding model is missing or busy, 400 = bad `q`. */
export async function getSemanticSearch(
  q: string,
  lang: SemanticLang,
  signal?: AbortSignal,
  scope?: { source: SemanticSource; forModel?: string }
): Promise<SemanticSearchResponse> {
  const params = new URLSearchParams({ q, lang })
  if (scope) {
    params.set('source', scope.source)
    if (scope.forModel) params.set('forModel', scope.forModel)
  }
  return semanticSearchResponseSchema.parse(await getJson(`${SEMANTIC_SEARCH_PATH}?${params}`, signal))
}

/** Catalog models nearest to a model page in the vector index, in the page language; online-only, empty when the model is not indexed. */
export async function getSimilarModels(
  make: string,
  model: string,
  lang: SemanticLang,
  signal?: AbortSignal
): Promise<SimilarModelsResponse> {
  return similarModelsResponseSchema.parse(
    await getJson(`${SIMILAR_MODELS_PATH}?${new URLSearchParams({ make, model, lang })}`, signal)
  )
}

/** The catalog page (if any) a brand + model belongs to: `page` is null when there is none, so a card links only to real pages. */
export async function getCatalogLookup(brand: string, model: string): Promise<CatalogLookup> {
  return catalogLookupSchema.parse(await getJson(`/api/catalog/lookup?${new URLSearchParams({ brand, model })}`))
}

/** Every make with its car count (`/cars`). */
export async function getCatalogMakes(): Promise<CatalogMakes> {
  return catalogMakesSchema.parse(await getJson('/api/catalog/makes'))
}

/** One make and its model pages (`/cars/:make`). A 404 means there is no such page. */
export async function getCatalogMake(make: string): Promise<CatalogMake> {
  return catalogMakeSchema.parse(await getJson(`/api/catalog/${encodeURIComponent(make)}`))
}

/** Registry rollup of one catalog model (`/cars/:make/:model`). A 404 means there is no such page. */
export async function getCatalogModel(make: string, model: string): Promise<CatalogModel> {
  return catalogModelSchema.parse(
    await getJson(`/api/catalog/${encodeURIComponent(make)}/${encodeURIComponent(model)}`)
  )
}

/** Per make year breakdown of one catalog model (the generation stats). Empty `byYear` until the catalog is rebuilt. */
export async function getCatalogYears(make: string, model: string): Promise<CatalogYearStats> {
  return catalogYearStatsSchema.parse(
    await getJson(`/api/catalog/${encodeURIComponent(make)}/${encodeURIComponent(model)}/years`)
  )
}

export async function getSafetyStats(): Promise<SafetyStatsResponse> {
  return safetyStatsResponseSchema.parse(await getJson('/api/safety/stats'))
}

const yearSuffix = (year?: number): string => (year === undefined ? '' : `?year=${year}`)

/** Online-only air-raid alerts (docs/alarm-plan.md). Throws `ApiError` on 503 (no or stale data): callers hide, never show "no alert". */
export async function getAlarms(): Promise<AlarmsResponse> {
  return alarmsResponseSchema.parse(await getJson('/api/alarms'))
}

/** Online-only yearly air-raid alert history (MIT siren dataset rollup); `year` undefined = the newest year. */
export async function getAlarmHistory(year?: number): Promise<AlarmHistoryResponse> {
  return alarmHistoryResponseSchema.parse(await getJson(`/api/alarms/history${yearSuffix(year)}`))
}

/** Online-only: today's alerts from the API recorder (Kyiv day). */
export async function getAlarmStats(): Promise<AlarmStatsResponse> {
  return alarmStatsResponseSchema.parse(await getJson('/api/alarms/stats'))
}

export async function getRoadSafetyRegions(year?: number): Promise<RoadSafetyRegionsResponse> {
  return roadSafetyRegionsResponseSchema.parse(await getJson(`/api/road-safety/regions${yearSuffix(year)}`))
}

export async function getRoadSafetyRoads(year?: number): Promise<RoadSafetyRoadsResponse> {
  const params = new URLSearchParams({ limit: '15' })
  if (year !== undefined) params.set('year', String(year))
  return roadSafetyRoadsResponseSchema.parse(await getJson(`/api/road-safety/roads?${params.toString()}`))
}

export async function getRoadSafetyCauses(year?: number): Promise<RoadSafetyCausesResponse> {
  return roadSafetyCausesResponseSchema.parse(await getJson(`/api/road-safety/causes${yearSuffix(year)}`))
}

export async function getRoadSafetyTime(year?: number): Promise<RoadSafetyTimeResponse> {
  return roadSafetyTimeResponseSchema.parse(await getJson(`/api/road-safety/time${yearSuffix(year)}`))
}

export async function getRoadSafetyHazards(opts: {
  year?: number
  region?: string
  kind?: string
}): Promise<RoadSafetyHazardsResponse> {
  const params = new URLSearchParams()
  if (opts.year !== undefined) params.set('year', String(opts.year))
  if (opts.region) params.set('region', opts.region)
  if (opts.kind) params.set('kind', opts.kind)
  const qs = params.toString()
  return roadSafetyHazardsResponseSchema.parse(await getJson(`/api/road-safety/hazards${qs ? `?${qs}` : ''}`))
}

export async function getFuelStats(): Promise<FuelStatsResponse> {
  return fuelStatsResponseSchema.parse(await getJson('/api/fuel/stats'))
}

export async function getPowertrainStats(): Promise<PowertrainStatsResponse> {
  return powertrainStatsResponseSchema.parse(await getJson('/api/fuel/powertrains'))
}

// Our own transcode-and-cache proxy (the source .wmv can't play in any modern browser).
export function safetyVideoUrl(nhtsaVideoUrl: string): string {
  return `${BASE}/api/safety/video?${new URLSearchParams({ url: nhtsaVideoUrl }).toString()}`
}

export async function suggestBodies(q: string): Promise<BodySuggestionsResponse> {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  return bodySuggestionsResponseSchema.parse(await getJson(`/api/search/bodies?${params.toString()}`))
}

export async function getOperations(): Promise<OperSuggestionsResponse> {
  return operSuggestionsResponseSchema.parse(await getJson('/api/search/operations'))
}

export async function suggestBrands(q: string): Promise<BrandSuggestionsResponse> {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  return brandSuggestionsResponseSchema.parse(await getJson(`/api/search/brands?${params.toString()}`))
}

export async function suggestModels(brand: string | undefined, q: string): Promise<ModelSuggestionsResponse> {
  const params = new URLSearchParams()
  if (brand) params.set('brand', brand)
  if (q) params.set('q', q)
  return modelSuggestionsResponseSchema.parse(await getJson(`/api/search/models?${params.toString()}`))
}

export type VehicleSearchFilters = {
  brand?: string
  model?: string
  yearFrom?: number
  yearTo?: number
  fuel?: VehicleFuel
  color?: VehicleColor
  kind?: VehicleKind
  purpose?: VehiclePurpose
  body?: string
  region?: string
  oper?: number
  sort?: SearchSortKey
  dir?: SearchSortDir
  page: number
  pageSize: number
}

export async function searchVehicles(filters: VehicleSearchFilters): Promise<SearchResponse> {
  const params = new URLSearchParams()
  if (filters.brand) params.set('brand', filters.brand)
  if (filters.model) params.set('model', filters.model)
  if (filters.yearFrom != null) params.set('yearFrom', String(filters.yearFrom))
  if (filters.yearTo != null) params.set('yearTo', String(filters.yearTo))
  if (filters.fuel) params.set('fuel', filters.fuel)
  if (filters.color) params.set('color', filters.color)
  if (filters.kind) params.set('kind', filters.kind)
  if (filters.purpose) params.set('purpose', filters.purpose)
  if (filters.body) params.set('body', filters.body)
  if (filters.region) params.set('region', filters.region)
  if (filters.oper != null) params.set('oper', String(filters.oper))
  if (filters.sort) params.set('sort', filters.sort)
  if (filters.dir) params.set('dir', filters.dir)
  params.set('page', String(filters.page))
  params.set('pageSize', String(filters.pageSize))
  return searchResponseSchema.parse(await getJson(`/api/search?${params.toString()}`))
}

// Bundled static asset (apps/web/public/), not an /api/* response — no BASE
// prefix, no Zod (it's our own build artifact, not user-facing API contract).
export async function getUkraineGeography(): Promise<UkraineGeography> {
  const res = await fetch('/ukraine-adm1.geojson', { headers: { accept: 'application/geo+json' } })
  if (!res.ok) throw new ApiError(res.status, res.statusText)
  return res.json() as Promise<UkraineGeography>
}

// Static alarm-map shapes (oblasts / raions / communities), same rules as `getUkraineGeography`.
export async function getAlarmGeography(
  layer: 'oblasts' | 'raions' | 'hromadas'
): Promise<FeatureCollection<Geometry>> {
  const res = await fetch(`/ukraine-alarm-${layer}.geojson`, { headers: { accept: 'application/geo+json' } })
  if (!res.ok) throw new ApiError(res.status, res.statusText)
  return res.json() as Promise<FeatureCollection<Geometry>>
}

/**
 * Uses only the self-hosted, free own-model recognizer (services/alpr). There
 * is deliberately no fallback to the metered Plate Recognizer cloud API — if
 * the local container is down the call fails. The `/cloud` API route still
 * exists but nothing in the web app calls it. See PLAN.md's "Own ALPR model"
 * section.
 */
export async function recognizePlate(
  file: File,
  signal?: AbortSignal,
  onUpload?: (pct: number) => void,
  onStep?: (step: PhotoServerStep) => void
): Promise<PlateRecognizeResponse & { fromDocument: boolean; vehicles: PhotoVehicle[] }> {
  const body = await xhrPostImage('/api/recognize/plate/local', file, signal, onUpload, onStep)
  return {
    ...plateRecognizeResponseSchema.parse(body),
    fromDocument: isDocumentRead(body),
    // Best-effort extra (outside `schemas.ts`): a malformed one is simply no check, never a failed recognition.
    vehicles: photoVehiclesSchema.safeParse(body).data?.vehicles ?? []
  }
}

/** Looks-like guesses of the cars in a photo with no readable plate. Best-effort for the caller: 503 (feature off) and errors mean "no cards". */
export async function recognizeModel(
  file: File,
  signal?: AbortSignal,
  onUpload?: (pct: number) => void,
  onStep?: (step: PhotoServerStep) => void
): Promise<PhotoModelsResponse> {
  return photoModelsResponseSchema.parse(await xhrPostImage('/api/recognize/model', file, signal, onUpload, onStep))
}

export async function recognizeVin(
  file: File,
  signal?: AbortSignal,
  onUpload?: (pct: number) => void
): Promise<VinRecognizeResponse> {
  return vinRecognizeResponseSchema.parse(await xhrPostImage('/api/recognize/vin', file, signal, onUpload))
}

/** The recognizer marks a read taken from a registration certificate (name/address on it): such a photo is not shareable. */
const recognizeSourceSchema = z.object({ source: z.literal('document').optional() })

export function isDocumentRead(body: unknown): boolean {
  return recognizeSourceSchema.safeParse(body).data?.source === 'document'
}

/** Shared photo links (signed-in): contract in packages/shared/src/shares.ts, never cached offline. */
export async function createShare(file: File, signal?: AbortSignal): Promise<CreateShareResponse> {
  const form = new FormData()
  form.append('image', file)
  const res = await fetch(`${BASE}/api/shares`, {
    method: 'POST',
    body: form,
    signal,
    credentials: 'include',
    headers: { accept: 'application/json' }
  })
  return createShareResponseSchema.parse(await unwrap(res))
}

export async function getMyShares(): Promise<MySharesResponse> {
  return mySharesResponseSchema.parse(await sendJson('GET', '/api/shares'))
}

export async function deleteShare(id: string): Promise<void> {
  await sendJson('DELETE', `/api/shares/${encodeURIComponent(id)}`)
}

/** Manual blur editor: every stroke so far; the server re-renders the copy from the unblurred upload (same link). */
export async function retouchShare(id: string, strokes: RetouchStroke[]): Promise<RetouchShareResponse> {
  return retouchShareResponseSchema.parse(
    await sendJson('POST', `/api/shares/${encodeURIComponent(id)}/retouch`, { strokes })
  )
}

/** Confirm: the server deletes the private unblurred upload. */
export async function dropShareOriginal(id: string): Promise<void> {
  await sendJson('DELETE', `/api/shares/${encodeURIComponent(id)}/original`)
}

export async function getShare(token: string): Promise<ShareMetaResponse> {
  return shareMetaResponseSchema.parse(await getJson(`/api/shares/${encodeURIComponent(token)}`))
}

/** `version` is a cache-buster for the copy that was just retouched. */
export function shareImageUrl(token: string, version = 0): string {
  return `${BASE}/api/shares/${encodeURIComponent(token)}/image${version ? `?v=${version}` : ''}`
}

/** The signed-in owner's copy by share id (works on any device, unlike the token URL). */
export function ownShareImageUrl(id: string): string {
  return `${BASE}/api/shares/${encodeURIComponent(id)}/preview`
}

export async function getModels3d(brand: string, model: string): Promise<Models3dResponse> {
  const params = new URLSearchParams({ brand, model })
  return models3dResponseSchema.parse(await getJson(`/api/models3d?${params.toString()}`))
}

export async function getModels360(brand: string, model: string): Promise<Models360Response> {
  const params = new URLSearchParams({ brand, model })
  return models360ResponseSchema.parse(await getJson(`/api/models360?${params.toString()}`))
}

export async function getReviews(brand: string, model: string, year: number | null): Promise<ReviewsResponse> {
  const params = new URLSearchParams({ brand })
  if (model) params.set('model', model)
  if (year != null) params.set('year', String(year))
  return reviewsResponseSchema.parse(await getJson(`/api/reviews?${params.toString()}`))
}

/** Auto-news (persisted RSS headlines): a car's model/brand news, or — without a brand — the latest overall. */
export async function getNews(
  brand?: string,
  model?: string | null,
  year?: number | null,
  lang?: 'uk'
): Promise<NewsFeedResponse> {
  const params = new URLSearchParams()
  if (brand) params.set('brand', brand)
  if (brand && model) params.set('model', model)
  if (brand && year != null) params.set('year', String(year))
  if (lang) params.set('lang', lang)
  return newsFeedResponseSchema.parse(await getJson(`/api/news?${params.toString()}`))
}

/** Brand / parent-group YouTube channel uploads (persisted by pnpm ingest:social) for a car's brand; empty when the brand has no channel. */
export async function getSocial(brand: string): Promise<SocialResponse> {
  return socialResponseSchema.parse(await getJson(`/api/social?brand=${encodeURIComponent(brand)}`))
}

/** Price series of the listed company behind a car's brand (live, proxied); `company: null` when the brand has no listing. */
export async function getStock(brand: string, range: StockRange): Promise<StockResponse> {
  return stockResponseSchema.parse(await getJson(`/api/stocks?brand=${encodeURIComponent(brand)}&range=${range}`))
}

/** One instrument (main listing, preferred, ADR, other venue) of the make's listed company, with the facts Yahoo reports. */
export async function getStockQuote(brand: string, symbol: string, range: StockRange): Promise<StockQuoteResponse> {
  const params = new URLSearchParams({ brand, symbol, range })
  return stockQuoteResponseSchema.parse(await getJson(`/api/stocks/quote?${params}`))
}

/** Yahoo Finance headlines of the listed company behind a car's brand (live, proxied); empty when the brand has no listing. */
export async function getStockNews(brand: string): Promise<StockNewsResponse> {
  return stockNewsResponseSchema.parse(await getJson(`/api/stocks/news?brand=${encodeURIComponent(brand)}`))
}

/** One page of the /news archive, optionally narrowed to some source ids. */
export async function getNewsPage(opts: {
  page: number
  pageSize: number
  sources: string[]
  q: string
  order: 'asc' | 'desc'
  lang?: 'uk'
}): Promise<NewsFeedPageResponse> {
  const { page, pageSize, sources, q, order, lang } = opts
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), order })
  if (q) params.set('q', q)
  if (sources.length) params.set('source', sources.join(','))
  if (lang) params.set('lang', lang)
  return newsFeedPageResponseSchema.parse(await getJson(`/api/news/list?${params.toString()}`))
}

export async function getAuthConfig(): Promise<AuthConfigResponse> {
  return authConfigResponseSchema.parse(await getJson('/api/auth/config'))
}

export async function getSession(): Promise<SessionResponse> {
  return sessionResponseSchema.parse(await sendJson('GET', '/api/auth/me'))
}

/** Exchanges the Google Identity Services credential (an ID token) for our own session cookie. */
export async function signInWithGoogle(credential: string): Promise<SessionResponse> {
  return sessionResponseSchema.parse(await sendJson('POST', '/api/auth/google', { credential }))
}

/** Exchanges the Telegram Login Widget's signed user object for our own session cookie. */
export async function signInWithTelegram(payload: TelegramSignInRequest): Promise<SessionResponse> {
  return sessionResponseSchema.parse(await sendJson('POST', '/api/auth/telegram', payload))
}

/** Step 1 of email sign-in: mails a code + magic link. The answer is the same whether or not the address has an account. */
export async function startEmailSignIn(request: EmailStartRequest): Promise<EmailStartResponse> {
  return emailStartResponseSchema.parse(await sendJson('POST', '/api/auth/email/start', request))
}

export async function verifyEmailCode(request: EmailVerifyRequest): Promise<SessionResponse> {
  return sessionResponseSchema.parse(await sendJson('POST', '/api/auth/email/verify', request))
}

export async function verifyEmailLink(request: EmailLinkVerifyRequest): Promise<SessionResponse> {
  return sessionResponseSchema.parse(await sendJson('POST', '/api/auth/email/verify-link', request))
}

/** Thrown (as the 403 message) by sensitive endpoints when the session's last sign-in is too old. */
export function isReauthRequired(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.message === REAUTH_REQUIRED
}

export async function getSignInMethods(): Promise<SignInMethodsResponse> {
  return signInMethodsResponseSchema.parse(await sendJson('GET', '/api/auth/methods'))
}

export async function getSessions(): Promise<SessionsResponse> {
  return sessionsResponseSchema.parse(await sendJson('GET', '/api/auth/sessions'))
}

export async function revokeSession(id: string): Promise<void> {
  await sendJson('DELETE', `/api/auth/sessions/${encodeURIComponent(id)}`)
}

export async function revokeOtherSessions(): Promise<void> {
  await sendJson('POST', '/api/auth/sessions/revoke-others')
}

export async function startReauthEmail(request: ReauthEmailStartRequest): Promise<EmailStartResponse> {
  return emailStartResponseSchema.parse(await sendJson('POST', '/api/auth/reauth/email/start', request))
}

export async function verifyReauthEmail(request: EmailVerifyRequest): Promise<ReauthResponse> {
  return reauthResponseSchema.parse(await sendJson('POST', '/api/auth/reauth/email/verify', request))
}

export async function reauthWithGoogle(credential: string): Promise<ReauthResponse> {
  return reauthResponseSchema.parse(await sendJson('POST', '/api/auth/reauth/google', { credential }))
}

export async function reauthWithTelegram(payload: TelegramSignInRequest): Promise<ReauthResponse> {
  return reauthResponseSchema.parse(await sendJson('POST', '/api/auth/reauth/telegram', payload))
}

export async function startSetEmail(request: SetEmailStartRequest): Promise<EmailStartResponse> {
  return emailStartResponseSchema.parse(await sendJson('POST', '/api/auth/set-email/start', request))
}

export async function verifySetEmail(request: EmailVerifyRequest): Promise<SessionResponse> {
  return sessionResponseSchema.parse(await sendJson('POST', '/api/auth/set-email/verify', request))
}

export async function linkProvider(provider: LinkableProvider, body: unknown): Promise<void> {
  await sendJson('POST', `/api/auth/link/${provider}`, body)
}

export async function unlinkProvider(provider: LinkableProvider): Promise<void> {
  await sendJson('DELETE', `/api/auth/methods/${provider}`)
}

export async function signOut(): Promise<SessionResponse> {
  return sessionResponseSchema.parse(await sendJson('POST', '/api/auth/logout'))
}

export async function deleteAccount(): Promise<SessionResponse> {
  return sessionResponseSchema.parse(await sendJson('DELETE', '/api/auth/me'))
}

/** `POST` target of the chat stream (the route must stay exactly `POST /api/chat`, the Cloudflare region rule matches it). */
export const chatUrl = `${BASE}/api/chat`

/**
 * `PATCH` target of the feedback on one answer (the `answerId` of the `done` event). Enums and one boolean only, no text.
 * Best effort: the answer is already shown, so a failure (offline, a trace older than the 90-day retention = 404) is dropped.
 */
export async function sendChatFeedback(answerId: string, body: ChatFeedback): Promise<void> {
  try {
    await fetch(`${BASE}/api/chat/answers/${encodeURIComponent(answerId)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true
    })
  } catch {
    // best effort
  }
}

/** Visitors the chat is off for (region, no key) get `enabled: false`; the launcher stays hidden. Never edge-cached. */
export async function getChatStatus(signal?: AbortSignal): Promise<ChatStatus> {
  return chatStatusSchema.parse(await getJson('/api/chat/status', signal))
}

export async function getFeatures(): Promise<FeaturesResponse> {
  return featuresResponseSchema.parse(await sendJson('GET', '/api/features'))
}

export async function saveFeatures(request: FeaturesUpdateRequest): Promise<FeaturesResponse> {
  return featuresResponseSchema.parse(await sendJson('PUT', '/api/features', request))
}

/** Switches the monthly "what's new" mail on or off for the signed-in user; answers with the refreshed session. */
export async function setMarketingOptIn(optIn: boolean): Promise<SessionResponse> {
  return sessionResponseSchema.parse(await sendJson('PUT', '/api/digest/subscription', { optIn }))
}

/** The unsubscribe page's button; `token` is the signed value from the mail link. */
export async function unsubscribeDigest(token: string): Promise<void> {
  await sendJson('POST', '/api/digest/unsubscribe', { token })
}

export async function getAdminDigest(): Promise<AdminDigestStatus> {
  return adminDigestStatusSchema.parse(await sendJson('GET', '/api/admin/digest'))
}

export async function sendAdminDigestTest(): Promise<{ sentTo: string | null }> {
  return adminDigestTestResponseSchema.parse(await sendJson('POST', '/api/admin/digest/test'))
}

export async function getAdminUsers(): Promise<AdminUsersResponse> {
  return adminUsersResponseSchema.parse(await sendJson('GET', '/api/admin/users'))
}

export async function getAdminStats(): Promise<AdminStatsResponse> {
  return adminStatsResponseSchema.parse(await sendJson('GET', '/api/admin/stats'))
}

export async function getAdminAnalytics(): Promise<AdminAnalyticsResponse> {
  return adminAnalyticsResponseSchema.parse(await sendJson('GET', '/api/admin/analytics'))
}

export async function getAdminCloudflare(): Promise<AdminCloudflareResponse> {
  return adminCloudflareResponseSchema.parse(await sendJson('GET', '/api/admin/cloudflare'))
}

export async function getAdminLinks(): Promise<AdminLinksResponse> {
  return adminLinksResponseSchema.parse(await sendJson('GET', '/api/admin/links'))
}

export async function getAdminServer(): Promise<AdminServerResponse> {
  return adminServerResponseSchema.parse(await sendJson('GET', '/api/admin/server'))
}

/** Redacted container logs from Loki (`status` says whether the source is off or down; always HTTP 200). */
export async function getAdminLogs(query: AdminLogsQueryInput): Promise<AdminLogsResponse> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === '') continue
    params.set(key, Array.isArray(value) ? value.join(',') : String(value))
  }
  return adminLogsResponseSchema.parse(await sendJson('GET', `/api/admin/logs?${params}`))
}

/** Chat answer quality aggregates over the last `days` days (admin only, online only, never cached). */
export async function getAdminChatQuality(days: number): Promise<AdminChatQualityResponse> {
  return adminChatQualityResponseSchema.parse(await sendJson('GET', `${ADMIN_CHAT_QUALITY_PATH}?days=${days}`))
}

/** Raw vector retrieval + ILIKE comparison (admin only, online only, never cached). `limit` is optional (server default). */
export async function getAdminVectors(
  query: Pick<AdminVectorsQuery, 'q' | 'lang' | 'source'> & { limit?: number }
): Promise<AdminVectorsResponse> {
  const params = new URLSearchParams({ q: query.q, lang: query.lang })
  if (query.source) params.set('source', query.source)
  if (query.limit) params.set('limit', String(query.limit))
  return adminVectorsResponseSchema.parse(await sendJson('GET', `${ADMIN_VECTORS_PATH}?${params}`))
}

export async function getAdminVectorMisses(
  query: Partial<AdminVectorMissesQuery> = {}
): Promise<AdminVectorMissesResponse> {
  const params = new URLSearchParams()
  if (query.label && query.label !== 'all') params.set('label', query.label)
  if (query.lang) params.set('lang', query.lang)
  if (query.minHits && query.minHits > 1) params.set('minHits', String(query.minHits))
  if (query.sort && query.sort !== 'seen') params.set('sort', query.sort)
  const qs = params.size > 0 ? `?${params}` : ''
  return adminVectorMissesResponseSchema.parse(await sendJson('GET', `${ADMIN_VECTOR_MISSES_PATH}${qs}`))
}

/** Sets or clears triage labels, one per item (a row, a bulk selection or an undo). */
export async function putAdminMissLabels(request: AdminMissLabelsRequest): Promise<AdminMissUpdateResponse> {
  return adminMissUpdateResponseSchema.parse(await sendJson('PUT', ADMIN_VECTOR_MISS_LABELS_PATH, request))
}

/** Marks a labelled miss for `pnpm ai:golden:export` (`expect: null` takes it off the list). */
export async function putAdminMissPromote(request: AdminMissPromoteRequest): Promise<AdminMissUpdateResponse> {
  return adminMissUpdateResponseSchema.parse(await sendJson('PUT', ADMIN_VECTOR_MISS_PROMOTE_PATH, request))
}

export async function getAdminLogContainers(): Promise<AdminLogContainersResponse> {
  return adminLogContainersResponseSchema.parse(await sendJson('GET', '/api/admin/logs/containers'))
}

/** Pushes this device's favorites/history (tombstones included) and returns the merged server state. */
export async function syncSaved(request: SyncRequest): Promise<SyncResponse> {
  return syncResponseSchema.parse(await sendJson('POST', '/api/sync', request))
}

export async function getSettings(): Promise<SettingsResponse> {
  return settingsResponseSchema.parse(await sendJson('GET', '/api/settings'))
}

/** Saves the settings document if it is newer than the server's; returns whichever document is now current. */
export async function putSettings(request: SettingsUpdateRequest): Promise<SettingsResponse> {
  return settingsResponseSchema.parse(await sendJson('PUT', '/api/settings', request))
}

/** National Police "wanted for unlawful taking" list: the plate and/or VIN, current and earlier records. */
export async function getWanted(plate: string | null, vin: string | null): Promise<WantedResponse> {
  const params = new URLSearchParams()
  if (plate) params.set('plate', plate)
  if (vin) params.set('vin', vin)
  return wantedResponseSchema.parse(await getJson(`/api/wanted?${params.toString()}`))
}

/** "Cars for sale" (CarAPIS) for a make + model: raw registry / VIN-decoded names, the API maps them to catalogue slugs. */
export async function getMarket(make: string, model: string, kind: MarketKind): Promise<MarketResponse> {
  const path = `/api/market/${encodeURIComponent(make)}/${encodeURIComponent(model)}?kind=${kind}`
  return marketResponseSchema.parse(await getJson(path))
}

/** One listing's detail for the modal (1 CarAPIS request on a cache miss). */
export async function getMarketDetail(id: string): Promise<MarketDetail> {
  return marketDetailSchema.parse(await getJson(`/api/market/vehicle/${encodeURIComponent(id)}`))
}

/** Aggregates for the /wanted page: totals, by year / region / brand / model / type / colour, recent lists. */
export async function getWantedStats(): Promise<WantedStatsResponse> {
  return wantedStatsResponseSchema.parse(await getJson('/api/wanted/stats'))
}

/** Wanted-for-theft cases of one catalog model against its fleet and the all-model average (`/api/wanted/theft`). */
export async function getTheft(make: string, model: string): Promise<TheftResponse> {
  return theftResponseSchema.parse(
    await getJson(`/api/wanted/theft?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}`)
  )
}

export async function getContactConfig(): Promise<ContactConfig> {
  return contactConfigSchema.parse(await getJson('/api/contact/config'))
}

export async function sendContactMessage(request: ContactRequest): Promise<void> {
  await sendJson('POST', '/api/contact', request)
}

export async function startContactCode(request: ContactStartRequest): Promise<EmailStartResponse> {
  return emailStartResponseSchema.parse(await sendJson('POST', '/api/contact/start', request))
}

/** SETAM auction lots (seized property) that named this plate and/or VIN, newest lot first. */
export async function getAuctionLots(plate: string | null, vin: string | null): Promise<AuctionResponse> {
  const params = new URLSearchParams()
  if (plate) params.set('plate', plate)
  if (vin) params.set('vin', vin)
  return auctionResponseSchema.parse(await getJson(`/api/auctions?${params.toString()}`))
}

/** Aggregates for the /auctions page: totals and breakdowns by month / region / make / year. */
export async function getAuctionStats(): Promise<AuctionStatsResponse> {
  return auctionStatsResponseSchema.parse(await getJson('/api/auctions/stats'))
}

/** One page of the public auction lot list (filters, sort). */
export async function getAuctionList(query: AuctionListQuery): Promise<AuctionListResponse> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return auctionListResponseSchema.parse(await getJson(`/api/auctions/lots?${params.toString()}`))
}

/** The 3DTuning page to link for a car, or `link: null` (see `matchTuning`). */
export async function getTuning(
  brand: string,
  model: string,
  year: number,
  body?: string | null
): Promise<TuningResponse> {
  const params = new URLSearchParams({ brand, model, year: String(year) })
  if (body) params.set('body', body)
  return tuningResponseSchema.parse(await getJson(`/api/tuning?${params.toString()}`))
}

/** One page of the virtual showroom (every make/model with a 360, 3D or 3DTuning view). */
export async function getShowroom(q: string, kind: ShowroomFilter, offset: number): Promise<ShowroomList> {
  const params = new URLSearchParams({ kind, offset: String(offset) })
  if (q) params.set('q', q)
  return showroomListSchema.parse(await getJson(`/api/showroom?${params.toString()}`))
}

/** What one showroom entry opens, by the slugs the list returned. */
export async function getShowroomDetail(brand: string, model: string): Promise<ShowroomDetail> {
  const params = new URLSearchParams({ brand, model })
  return showroomDetailSchema.parse(await getJson(`/api/showroom/detail?${params.toString()}`))
}

/** Online-only war-loss figures (General Staff approximate numbers, our own daily copy). 404 until the first day is stored. */
export async function getLosses(): Promise<LossesResponse> {
  return lossesResponseSchema.parse(await getJson('/api/losses'))
}

/** Online-only DREAM recovery projects per region (our own daily copy). 404 until the first load hides the view. */
export async function getDreamSummary(): Promise<DreamSummaryResponse> {
  return dreamSummaryResponseSchema.parse(await getJson('/api/dream/summary'))
}

/** Online-only: one loss category over time, oldest first. */
export async function getLossesHistory(category: LossCategory): Promise<LossesHistoryResponse> {
  return lossesHistoryResponseSchema.parse(await getJson(`/api/losses/history?category=${category}`))
}

/** Daily Gemini counters over the last `days` days (admin only, online only, never cached). */
export async function getAdminAiUsage(days: number): Promise<AdminAiUsageResponse> {
  return adminAiUsageResponseSchema.parse(await sendJson('GET', `${ADMIN_AI_USAGE_PATH}?days=${days}`))
}

/** The race WebSocket (`/api/race/ws`): the API's own origin, `wss:` on https. */
export function raceSocketUrl(): string {
  const url = new URL('/api/race/ws', BASE || window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.toString()
}

export async function getSpeechStatus(): Promise<SpeechStatus> {
  return speechStatusSchema.parse(await getJson('/api/speech/status'))
}

/** `wav` is 16 kHz mono 16-bit (`lib/voice-recorder.ts`). */
export async function transcribeSpeech(wav: Blob, lang: SpeechLang, signal?: AbortSignal): Promise<TranscribeResponse> {
  const form = new FormData()
  form.append('audio', wav, 'speech.wav')
  const res = await fetch(`${BASE}/api/speech/transcribe?lang=${lang}`, {
    method: 'POST',
    headers: { accept: 'application/json' },
    body: form,
    signal
  })
  return transcribeResponseSchema.parse(await unwrap(res))
}
