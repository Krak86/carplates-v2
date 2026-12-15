import { z } from 'zod'

/**
 * Finnish vehicle register (Traficom open data, CC BY 4.0) aggregates for a Ukrainian car's model. Every field is
 * `.nullable().optional()` (offline-safe, see `fuelReal.ts`); readers use `?? null`. Only cars still registered in Finland count,
 * and odometer figures are "km at the last inspection", never the current mileage.
 */
const num = z.number().nullable().optional()

/** p25 / p50 / p75 of the odometer reading. */
const kmSchema = z.object({ p25: num, p50: num, p75: num })

/** One first-use year of the matched model and fuel. */
export const fiYearSchema = z.object({
  /** Year of first use (`kayttoonottopvm`). */
  year: z.number().int(),
  /** Cars of this model/fuel/year still registered in Finland. */
  n: z.number().int(),
  /** Cars with a plausible odometer reading; the percentiles exist from `FI_MIN_KM_N` readings only. */
  kmN: z.number().int(),
  km: kmSchema.nullable().optional(),
  /** False when the year is too recent for a first inspection to have happened (the figure is biased low). */
  kmReliable: z.boolean().nullable().optional()
})
export type FiYear = z.infer<typeof fiYearSchema>

/** A categorical share list, largest first; `key` is the Traficom code (colour 0-9/X/Y/Z, body AA-AG, gearbox 1-9/X/Y): the web maps it. */
const shareListSchema = z
  .array(z.object({ key: z.string(), share: z.number() }))
  .nullable()
  .optional()

/** Spec medians of the picked year; the second EU spec source where RDW misses. Partial measures are hidden under `FI_MIN_DISPLAY_N` cars. */
export const fiSpecsSchema = z.object({
  powerKw: num,
  displacementCc: num,
  massKg: num,
  seats: num,
  lengthCm: num,
  widthCm: num,
  heightCm: num,
  co2GKm: num
})
export type FiSpecs = z.infer<typeof fiSpecsSchema>

export const fiMatchSchema = z.object({
  makeName: z.string(),
  modelName: z.string(),
  how: z.enum(['exact', 'alias', 'series', 'prefix']),
  crossMake: z.boolean(),
  /** Traficom fuel class the figures are for: petrol, diesel, electric, phev, hev, gas, hydrogen, other. */
  fuel: z.string(),
  /** The first-use year the single-year figures (n, colours, specs, `mileage`) are for: close to the car's year. */
  year: z.number().int(),
  exactYear: z.boolean(),
  /** Cars behind the picked year. */
  n: z.number().int(),
  small: z.boolean(),
  /** Year of the Traficom material (its date); the age of a car is counted against it. */
  sourceYear: z.number().int(),
  sourceDate: z.string(),
  /** Typical km at the last inspection for the picked year; null when too few readings or the year is too recent. */
  mileage: z.object({ kmN: z.number().int(), p25: num, p50: num, p75: num }).nullable().optional(),
  /** Every first-use year of the model/fuel, oldest first: the mileage-by-age chart and the "still on the road" counts. */
  byYear: z.array(fiYearSchema).nullable().optional(),
  colours: shareListSchema,
  bodyTypes: shareListSchema,
  gearboxes: shareListSchema,
  specs: fiSpecsSchema.nullable().optional()
})
export type FiMatch = z.infer<typeof fiMatchSchema>

export const fiStatsResponseSchema = z.object({
  brand: z.string(),
  model: z.string(),
  year: z.number().int(),
  match: fiMatchSchema.nullable().optional()
})
export type FiStatsResponse = z.infer<typeof fiStatsResponseSchema>
