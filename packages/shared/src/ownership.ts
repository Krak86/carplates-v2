import { z } from 'zod'

import { catalogSlugSchema } from './catalog.js'
import { OWNERSHIP_AGE_BANDS } from './dataInsights.js'

/** The band of a row that covers every age at purchase. */
export const OWNERSHIP_ALL_BANDS = 'all'

const countSchema = z.number().int().nonnegative()

/** One age band of a model (or of all models): tenure counts and quantiles in days. */
export const ownershipBandSchema = z.object({
  /** `OWNERSHIP_ALL_BANDS` or one of `OWNERSHIP_AGE_BANDS`. */
  band: z.enum([OWNERSHIP_ALL_BANDS, ...OWNERSHIP_AGE_BANDS]),
  tenures: countSchema,
  medianDays: countSchema,
  p25Days: countSchema,
  p75Days: countSchema,
  /** Tenures of at most one year. */
  flip1y: countSchema,
  /** Mean owner starts per vehicle of the cell. */
  avgOwners: z.number().nonnegative()
})
export type OwnershipBand = z.infer<typeof ownershipBandSchema>

/** A model with its all-ages row, for the /stats "Ownership" ranking. */
export const ownershipModelSchema = z.object({
  make: z.string(),
  model: z.string(),
  /** Display names from the catalog (`catalog_model`). */
  makeName: z.string(),
  modelName: z.string(),
  band: ownershipBandSchema
})
export type OwnershipModel = z.infer<typeof ownershipModelSchema>

/**
 * GET /api/stats/ownership[?make=&model=] - how long one owner keeps a car, from the gaps between owner starts in the
 * registry (a rollup, `stats_ownership`). `overall` = every model; `model` = the asked catalog slug (null when none or no
 * row); `top` = models with the most tenures (only without a model). Callers gate on `OWNERSHIP_MIN_TENURES`.
 * `asOf` = newest registry operation date at build time (null before the first build).
 */
export const ownershipResponseSchema = z.object({
  asOf: z.string().nullable(),
  overall: z.array(ownershipBandSchema),
  model: z.array(ownershipBandSchema).nullable(),
  top: z.array(ownershipModelSchema)
})
export type OwnershipResponse = z.infer<typeof ownershipResponseSchema>

/** Query of GET /api/stats/ownership: both slugs or none. */
export const ownershipQuerySchema = z
  .object({
    make: catalogSlugSchema.optional(),
    model: catalogSlugSchema.optional()
  })
  .refine(q => !!q.make === !!q.model, { message: 'make and model go together' })
export type OwnershipQuery = z.infer<typeof ownershipQuerySchema>
