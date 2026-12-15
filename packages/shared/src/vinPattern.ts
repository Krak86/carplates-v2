import { z } from 'zod'

/**
 * A decoder learned from the registry (`registry.vin_patterns`, scripts/src/vin-patterns.ts): the most common registered car
 * under the first 8 characters of a VIN (WMI + VDS). A fact about the fleet with that prefix, never about this one car; used when
 * NHTSA cannot decode the VIN (EU / Asian imports). Strings are the registry's own (Ukrainian) spellings.
 */
export const vinPatternSchema = z.object({
  /** Registered cars with this prefix. */
  n: z.number().int().positive(),
  brand: z.string(),
  model: z.string(),
  /** Share of those cars carrying this brand + model (always >= 0.6). */
  modelShare: z.number(),
  fuel: z.string().nullable(),
  capacity: z.number().int().nullable(),
  powerKw: z.number().int().nullable(),
  body: z.string().nullable(),
  yearMin: z.number().int().nullable(),
  yearMax: z.number().int().nullable(),
  /** Share of the cars that also carry the top fuel + engine size (how uniform the prefix is). */
  specShare: z.number()
})
export type VinPattern = z.infer<typeof vinPatternSchema>

/**
 * The extra field of the VIN response. Its own file, not `schemas.ts` (editing that discards saved offline data), so it is
 * `.nullable().optional()`: the web reads it from the raw body with `safeParse`, an old payload simply has none.
 */
export const vinPatternFieldSchema = z.object({
  vinPattern: vinPatternSchema.nullable().optional()
})
export type VinPatternField = z.infer<typeof vinPatternFieldSchema>
