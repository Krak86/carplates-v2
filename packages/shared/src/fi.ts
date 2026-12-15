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

/** One age bucket of the Finnish fleet (the same buckets as the /stats Ukraine age chart: new, 1-5, 6-10, 11-20, 21+). */
export const fiAgeBucketSchema = z.object({
  key: z.enum(['new', 'y1to5', 'y6to10', 'y11to20', 'y21plus']),
  n: z.number().int()
})

/** Cars first used in one year, split by Traficom fuel class. */
export const fiFleetYearSchema = z.object({
  year: z.number().int(),
  n: z.number().int(),
  petrol: z.number().int(),
  diesel: z.number().int(),
  hev: z.number().int(),
  phev: z.number().int(),
  electric: z.number().int(),
  other: z.number().int()
})
export type FiFleetYear = z.infer<typeof fiFleetYearSchema>

/**
 * A model of the "longest-living" ranking. `old / mature` = cars aged 15-24 as a share of cars aged 5-24 that are still
 * registered. A counts-based ratio of what is on the road today, never a survival rate (there is no production baseline).
 */
export const fiLongevityRowSchema = z.object({
  make: z.string(),
  model: z.string(),
  mature: z.number().int(),
  old: z.number().int(),
  share: z.number()
})
export type FiLongevityRow = z.infer<typeof fiLongevityRowSchema>

/** `/api/fi-stats/overview`: fleet-level context from the Finnish register (groups of at least 3 cars). */
export const fiOverviewSchema = z.object({
  sourceYear: z.number().int(),
  sourceDate: z.string(),
  /** Passenger cars in the aggregated groups. */
  cars: z.number().int(),
  /** The newest first-use years, oldest first. */
  byYear: z.array(fiFleetYearSchema),
  ageBuckets: z.array(fiAgeBucketSchema),
  /** Fuel classes of the whole fleet. */
  fuels: z.array(z.object({ fuel: z.string(), n: z.number().int() })),
  longest: z.array(fiLongevityRowSchema),
  /** Models behind the ranking (those that pass its gates). */
  rankedModels: z.number().int()
})
export type FiOverview = z.infer<typeof fiOverviewSchema>
