import { z } from 'zod'

import { catalogSlugSchema } from './catalog.js'
import { THEFT_CHIP_RATIO, THEFT_MIN_CASES, THEFT_MIN_FLEET } from './dataInsights.js'

const countSchema = z.number().int().nonnegative()

/** Wanted-for-theft records against the registered fleet of one model (or of all models). */
export const theftCellSchema = z.object({
  /** Records of the police wanted list that resolve to the model: still wanted plus since removed. */
  cases: countSchema,
  /** Of those, still on the list. */
  wanted: countSchema,
  /** Current registrations of the model (a de-registered stolen car is no longer in it). */
  fleet: countSchema
})
export type TheftCell = z.infer<typeof theftCellSchema>

const modelNamesSchema = z.object({
  make: z.string(),
  model: z.string(),
  /** Display names from the catalog (`catalog_model`). */
  makeName: z.string(),
  modelName: z.string()
})

export const theftModelRowSchema = modelNamesSchema.merge(theftCellSchema)
export type TheftModelRow = z.infer<typeof theftModelRowSchema>

export const theftRegionRowSchema = theftCellSchema.extend({ region: z.string() })
export type TheftRegionRow = z.infer<typeof theftRegionRowSchema>

export const theftRegionModelRowSchema = theftModelRowSchema.extend({ region: z.string() })
export type TheftRegionModelRow = z.infer<typeof theftRegionModelRowSchema>

/** `theft` block of `/api/wanted/stats`: the all-model average and the rankings that pass the minimum-sample gate. */
export const theftRankingSchema = z.object({
  /** ISO date of the wanted list refresh the numbers were built from. */
  asOf: z.string().nullable(),
  overall: theftCellSchema,
  byModel: z.array(theftModelRowSchema),
  byRegionModel: z.array(theftRegionModelRowSchema)
})
export type TheftRanking = z.infer<typeof theftRankingSchema>

/**
 * GET /api/wanted/theft?make=&model= - one catalog model against the all-model average, for the model page and the result card.
 * `model` is null when the model has no case; `regions` = the regions with the most cases of it. Callers gate with `theftHasEnoughData`.
 */
export const theftResponseSchema = z.object({
  asOf: z.string().nullable(),
  overall: theftCellSchema,
  model: theftCellSchema.nullable(),
  regions: z.array(theftRegionRowSchema)
})
export type TheftResponse = z.infer<typeof theftResponseSchema>

/** Query of GET /api/wanted/theft. */
export const theftQuerySchema = z.object({ make: catalogSlugSchema, model: catalogSlugSchema })
export type TheftQuery = z.infer<typeof theftQuerySchema>

/** Cases per 10 000 registered cars; null without a fleet. */
export const theftPer10k = (cell: TheftCell): number | null =>
  cell.fleet > 0 ? (cell.cases / cell.fleet) * 10_000 : null

/** The minimum-sample gate of the theft figures (`THEFT_MIN_FLEET` cars and `THEFT_MIN_CASES` cases). */
export const theftHasEnoughData = (cell: TheftCell | null | undefined): cell is TheftCell =>
  !!cell && cell.fleet >= THEFT_MIN_FLEET && cell.cases >= THEFT_MIN_CASES

/** How many times the all-model average the cell's rate is; null when either side is too thin or the average is zero. */
export function theftRatio(cell: TheftCell | null | undefined, overall: TheftCell): number | null {
  if (!theftHasEnoughData(cell)) return null
  const rate = theftPer10k(cell)
  const avg = theftPer10k(overall)
  return rate != null && avg != null && avg > 0 ? rate / avg : null
}

/** Result-card chip: a model with enough data at or above `THEFT_CHIP_RATIO` times the average. */
export const theftChipApplies = (cell: TheftCell | null | undefined, overall: TheftCell): boolean => {
  const ratio = theftRatio(cell, overall)
  return ratio != null && ratio >= THEFT_CHIP_RATIO
}
