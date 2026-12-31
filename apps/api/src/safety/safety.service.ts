import { BadGatewayException, Inject, Injectable, Logger } from '@nestjs/common'
import { nhtsaRatingsCache } from '@carplates/db'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { safetyRatingsResponseSchema, type SafetyRating, type SafetyRatingsResponse } from '@carplates/shared'

import { DEFAULT_JSON_MAX_BYTES, fetchJson } from '../common/fetch-json.js'
import { DbService } from '../db/db.service.js'
import { loadEnv } from '../env.js'
import { nhtsaModelCandidates } from './nhtsa-models.js'

const nhtsaVariantListSchema = z.object({ Results: z.array(z.object({ VehicleId: z.number() })).optional() })
type NhtsaVariant = NonNullable<z.infer<typeof nhtsaVariantListSchema>['Results']>[number]

const nhtsaRatingDetailSchema = z.object({
  VehicleId: z.number(),
  VehicleDescription: z.string(),
  OverallRating: z.string().nullish(),
  OverallFrontCrashRating: z.string().nullish(),
  FrontCrashDriversideRating: z.string().nullish(),
  FrontCrashPassengersideRating: z.string().nullish(),
  FrontCrashPicture: z.string().nullish(),
  FrontCrashVideo: z.string().nullish(),
  OverallSideCrashRating: z.string().nullish(),
  SideCrashDriversideRating: z.string().nullish(),
  SideCrashPassengersideRating: z.string().nullish(),
  SideCrashPicture: z.string().nullish(),
  SideCrashVideo: z.string().nullish(),
  RolloverRating: z.string().nullish(),
  RolloverRating2: z.string().nullish(),
  RolloverPossibility: z.union([z.number(), z.string()]).nullish(),
  RolloverPossibility2: z.union([z.number(), z.string()]).nullish(),
  dynamicTipResult: z.string().nullish(),
  SidePoleCrashRating: z.string().nullish(),
  SidePolePicture: z.string().nullish(),
  SidePoleVideo: z.string().nullish(),
  'combinedSideBarrierAndPoleRating-Front': z.string().nullish(),
  'combinedSideBarrierAndPoleRating-Rear': z.string().nullish(),
  'sideBarrierRating-Overall': z.string().nullish(),
  NHTSAElectronicStabilityControl: z.string().nullish(),
  NHTSAForwardCollisionWarning: z.string().nullish(),
  NHTSALaneDepartureWarning: z.string().nullish(),
  ComplaintsCount: z.number().nullish(),
  RecallsCount: z.number().nullish(),
  InvestigationCount: z.number().nullish()
})
const nhtsaRatingDetailListSchema = z.object({ Results: z.array(nhtsaRatingDetailSchema).optional() })

const UPSTREAM_TIMEOUT_MS = 10_000
/** Older answers are still served, and refreshed in the background (a new model year gets rated after its first lookup). */
export const RATINGS_FRESH_MS = 30 * 24 * 60 * 60 * 1000

@Injectable()
export class SafetyService {
  private readonly logger = new Logger(SafetyService.name)
  private readonly base = loadEnv().NHTSA_SAFETY_RATINGS_BASE_URL
  private readonly refreshing = new Set<string>()

  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  /**
   * Successful NHTSA answers (empty ones too) are kept in `registry.nhtsa_ratings_cache`, so a slow or failing api.nhtsa.gov only
   * matters for a vehicle nobody has asked about before. Failures are never stored.
   */
  async ratings(make: string, model: string, year: number): Promise<SafetyRatingsResponse> {
    const key = `${year}|${make.toLowerCase()}|${model.toLowerCase()}`
    const cached = await this.read(key)
    if (cached) {
      if (Date.now() - cached.fetchedAt.getTime() > RATINGS_FRESH_MS) this.refresh(key, make, model, year)
      // The key ignores case: answer with the caller's spelling.
      return { ...cached.response, make, model }
    }
    return this.load(key, make, model, year)
  }

  private async load(key: string, make: string, model: string, year: number): Promise<SafetyRatingsResponse> {
    const vehicleIds = await this.findVariants(make, model, year)

    const details = await Promise.all(vehicleIds.map(v => this.fetchRating(v.VehicleId)))
    const response: SafetyRatingsResponse = {
      make,
      model,
      year,
      ratings: details.flatMap(r => (r ? [r] : []))
    }

    await this.write(key, response)
    return response
  }

  /**
   * The registry's `model` is often a bare trim-less string ("6", not "Mazda6") or
   * has a trim suffix NHTSA doesn't carry ("3 MPS"). Try the exact value first —
   * cheap and correct for the common case — then a couple of normalized fallbacks
   * only when that comes back empty, stopping at the first real match.
   */
  private async findVariants(make: string, model: string, year: number): Promise<NhtsaVariant[]> {
    for (const candidate of nhtsaModelCandidates(make, model)) {
      const url = `${this.base}/SafetyRatings/modelyear/${year}/make/${encodeURIComponent(make)}/model/${encodeURIComponent(candidate)}?format=json`
      const variants = await this.get(url, nhtsaVariantListSchema)
      if (variants.Results && variants.Results.length > 0) return variants.Results
    }
    return []
  }

  private async fetchRating(vehicleId: number): Promise<SafetyRating | undefined> {
    const url = `${this.base}/SafetyRatings/VehicleId/${vehicleId}?format=json`
    const payload = await this.get(url, nhtsaRatingDetailListSchema)
    const raw = payload.Results?.[0]
    if (!raw) return undefined

    return {
      vehicleId: raw.VehicleId,
      description: raw.VehicleDescription,
      overallRating: raw.OverallRating ?? null,
      overallFrontCrashRating: raw.OverallFrontCrashRating ?? null,
      frontCrashDriversideRating: raw.FrontCrashDriversideRating ?? null,
      frontCrashPassengersideRating: raw.FrontCrashPassengersideRating ?? null,
      frontCrashPicture: raw.FrontCrashPicture ?? null,
      frontCrashVideo: raw.FrontCrashVideo ?? null,
      overallSideCrashRating: raw.OverallSideCrashRating ?? null,
      sideCrashDriversideRating: raw.SideCrashDriversideRating ?? null,
      sideCrashPassengersideRating: raw.SideCrashPassengersideRating ?? null,
      sideCrashPicture: raw.SideCrashPicture ?? null,
      sideCrashVideo: raw.SideCrashVideo ?? null,
      rolloverRating: raw.RolloverRating ?? null,
      rolloverRating2: raw.RolloverRating2 ?? null,
      rolloverPossibility: raw.RolloverPossibility != null ? Number(raw.RolloverPossibility) : null,
      rolloverPossibility2: raw.RolloverPossibility2 != null ? Number(raw.RolloverPossibility2) : null,
      dynamicTipResult: raw.dynamicTipResult ?? null,
      sidePoleCrashRating: raw.SidePoleCrashRating ?? null,
      sidePolePicture: raw.SidePolePicture ?? null,
      sidePoleVideo: raw.SidePoleVideo ?? null,
      combinedSideBarrierAndPoleRatingFront: raw['combinedSideBarrierAndPoleRating-Front'] ?? null,
      combinedSideBarrierAndPoleRatingRear: raw['combinedSideBarrierAndPoleRating-Rear'] ?? null,
      sideBarrierRatingOverall: raw['sideBarrierRating-Overall'] ?? null,
      electronicStabilityControl: raw.NHTSAElectronicStabilityControl ?? null,
      forwardCollisionWarning: raw.NHTSAForwardCollisionWarning ?? null,
      laneDepartureWarning: raw.NHTSALaneDepartureWarning ?? null,
      complaintsCount: raw.ComplaintsCount ?? null,
      recallsCount: raw.RecallsCount ?? null,
      investigationCount: raw.InvestigationCount ?? null
    }
  }

  private async get<S extends z.ZodType>(url: string, schema: S): Promise<z.infer<S>> {
    try {
      return await fetchJson(url, schema, { timeoutMs: UPSTREAM_TIMEOUT_MS, maxBytes: DEFAULT_JSON_MAX_BYTES })
    } catch (err) {
      this.logger.warn(`NHTSA safety ratings request failed: ${(err as Error).message}`)
      throw new BadGatewayException('NHTSA safety ratings request failed')
    }
  }

  private refresh(key: string, make: string, model: string, year: number): void {
    if (this.refreshing.has(key)) return
    this.refreshing.add(key)
    void this.load(key, make, model, year)
      // `get` already logged the upstream error; the stored answer stays.
      .catch(() => undefined)
      .finally(() => this.refreshing.delete(key))
  }

  /** A broken or unreadable row is a cache miss, never an error. */
  private async read(key: string): Promise<{ response: SafetyRatingsResponse; fetchedAt: Date } | undefined> {
    try {
      const [row] = await this.dbService.db
        .select()
        .from(nhtsaRatingsCache)
        .where(eq(nhtsaRatingsCache.cacheKey, key))
        .limit(1)
      const parsed = safetyRatingsResponseSchema.safeParse(row?.response)
      return row && parsed.success ? { response: parsed.data, fetchedAt: row.fetchedAt } : undefined
    } catch (err) {
      this.logger.warn(`ratings cache read failed: ${(err as Error).message}`)
      return undefined
    }
  }

  private async write(key: string, response: SafetyRatingsResponse): Promise<void> {
    try {
      const fetchedAt = new Date()
      await this.dbService.db
        .insert(nhtsaRatingsCache)
        .values({ cacheKey: key, response, fetchedAt })
        .onConflictDoUpdate({ target: nhtsaRatingsCache.cacheKey, set: { response, fetchedAt } })
    } catch (err) {
      this.logger.warn(`ratings cache write failed: ${(err as Error).message}`)
    }
  }
}
