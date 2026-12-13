import { z } from 'zod'

/**
 * VIN consistency flags (`registry.vin_flags`): facts about one VIN, never a verdict. Rules live in `dataInsights.ts`
 * (WMI maker, year character) and `scripts/src/vin-flags-fold.ts`.
 *   multi_plate  the VIN is on two or more plates whose catalog model differs
 *   wmi_brand    the WMI's maker differs from the registered make
 *   year_char    the model-year character is off the registered make year by more than a year
 */
export const VIN_FLAGS = ['multi_plate', 'wmi_brand', 'year_char'] as const
export type VinFlag = (typeof VIN_FLAGS)[number]

export const vinFlagSchema = z.enum(VIN_FLAGS)

/**
 * The extra field of the plate and VIN responses. Its own file, not `schemas.ts` (editing that discards saved offline data), so
 * it is `.nullable().optional()`: the web reads it from the raw body with `safeParse`, an old payload simply has none.
 */
export const vinFlagsFieldSchema = z.object({
  vinFlags: z.array(vinFlagSchema).nullable().optional()
})
export type VinFlagsField = z.infer<typeof vinFlagsFieldSchema>

/** One flag of GET /api/stats/vin-flags: `flagged` VINs out of `checked` registered cars the rule could be applied to. */
export const vinFlagTotalSchema = z.object({
  flag: vinFlagSchema,
  flagged: z.number().int().nonnegative(),
  checked: z.number().int().nonnegative()
})
export type VinFlagTotal = z.infer<typeof vinFlagTotalSchema>

/** GET /api/stats/vin-flags - aggregate counts only (no list of VINs). `asOf` = the refresh date, null before the first build. */
export const vinFlagsStatsResponseSchema = z.object({
  asOf: z.string().nullable(),
  totals: z.array(vinFlagTotalSchema)
})
export type VinFlagsStatsResponse = z.infer<typeof vinFlagsStatsResponseSchema>
