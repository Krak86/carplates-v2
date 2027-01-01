import { z } from 'zod'

import { fuelEconomyResponseSchema } from './schemas.js'

/**
 * EU real-world fuel consumption (OBFCM, JRC, CC BY 4.0) for one car, from `selectFuelRealWorld`. Every field is
 * `.nullable().optional()`: an offline-cached answer from before a field existed has no such key (the persisted cache is
 * rehydrated without re-parsing), so readers use `?? null`. Own file on purpose: editing `schemas.ts` discards saved offline data.
 */
const num = z.number().nullable().optional()

export const fuelRealWorldSchema = z.object({
  /** `year`: the figures are for registrations near the car's own year; `model`: a roll-up of every year of the model (say "registered 2021-2023"). */
  scope: z.enum(['year', 'model']),
  /** First-registration years the figures cover (OBFCM only has 2021-2023). */
  yearFrom: z.number().int(),
  yearTo: z.number().int(),
  /** Combustion fuel of the group: petrol, diesel, other. */
  fuelCategory: z.string(),
  /** ice, hev or phev. A PHEV has no gap (its official value assumes a utility factor): show kWh/100 km and the electric share. */
  powertrain: z.string(),
  /** Vehicles behind the figures. */
  n: z.number().int(),
  /** Fewer than `FUEL_REAL_SMALL_N` vehicles. */
  small: z.boolean(),
  rwL100P25: num,
  rwL100P50: num,
  rwL100P75: num,
  /** PHEV only. */
  rwKwh100P50: num,
  rwCo2P50: num,
  officialL100P50: num,
  officialCo2P50: num,
  /** Real vs official, per cent; null for a PHEV. A `model` roll-up is an n-weighted mean of the groups' medians (an approximation). */
  gapPctP25: num,
  gapPctP50: num,
  gapPctP75: num,
  /** Share of driving done on electricity, per cent; PHEV only. */
  edsPctP50: num
})
export type FuelRealWorld = z.infer<typeof fuelRealWorldSchema>

/** City / highway ranges of similar cars with the same fuel and engine size (`selectFuelCityHighway`, EPA rows only). */
export const fuelCityHighwaySchema = z.object({
  modelYear: z.number().int(),
  matches: z.number().int(),
  cityMin: z.number(),
  cityMax: z.number(),
  highwayMin: z.number(),
  highwayMax: z.number()
})
export type FuelCityHighway = z.infer<typeof fuelCityHighwaySchema>

/** `/api/fuel`: the label estimate (unchanged) plus the optional OBFCM block and city / highway split. Clients that parse with `fuelEconomyResponseSchema` simply do not see `realWorld`. */
export const fuelEconomyWithRealResponseSchema = fuelEconomyResponseSchema.extend({
  realWorld: fuelRealWorldSchema.nullable().optional(),
  cityHighway: fuelCityHighwaySchema.nullable().optional()
})
export type FuelEconomyWithRealResponse = z.infer<typeof fuelEconomyWithRealResponseSchema>

/** One make/model/registration-year/fuel/powertrain group of `registry.fuel_real_world` (no roll-up): the catalog's per-year table. */
export const fuelRealYearRowSchema = z.object({
  year: z.number().int(),
  fuelCategory: z.string(),
  powertrain: z.string(),
  n: z.number().int(),
  small: z.boolean(),
  rwL100P50: num,
  rwKwh100P50: num,
  officialL100P50: num,
  gapPctP50: num,
  edsPctP50: num
})
export type FuelRealYearRow = z.infer<typeof fuelRealYearRowSchema>

/** `/api/fuel/real-world`: every registration year of the matched model (empty rows = a miss, the block is hidden). */
export const fuelRealYearsResponseSchema = z.object({
  make: z.string(),
  model: z.string(),
  rows: z.array(fuelRealYearRowSchema)
})
export type FuelRealYearsResponse = z.infer<typeof fuelRealYearsResponseSchema>

/** A model (all registration years pooled, n-weighted mean of the group medians) in a real-world board. */
export const fuelRealModelRowSchema = z.object({
  make: z.string(),
  model: z.string(),
  fuelCategory: z.string(),
  powertrain: z.string(),
  n: z.number().int(),
  rwL100P50: num,
  rwKwh100P50: num,
  officialL100P50: num,
  gapPctP50: num,
  edsPctP50: num
})
export type FuelRealModelRow = z.infer<typeof fuelRealModelRowSchema>

const gapGroupSchema = z.object({
  n: z.number().int(),
  rwL100P50: num,
  officialL100P50: num,
  gapPctP50: num
})

/** `/api/fuel/real-world/overview`: OBFCM roll-ups for the /fuel panel and the rankings. Gaps are n-weighted means of medians. */
export const fuelRealOverviewSchema = z.object({
  yearFrom: z.number().int(),
  yearTo: z.number().int(),
  vehicles: z.number().int(),
  /** Per combustion fuel and powertrain (ice / hev / phev). A phev has no gap. */
  groups: z.array(gapGroupSchema.extend({ fuelCategory: z.string(), powertrain: z.string() })),
  /** Combustion cars (ice + hev) by brand, biggest gap first; brands under the floor are left out. */
  brands: z.array(gapGroupSchema.extend({ make: z.string() })),
  /** Thirstiest / most frugal models in real use per fuel (ice + hev only; PHEV and models under the floor excluded). */
  boards: z.object({
    petrol: z.object({ thirsty: z.array(fuelRealModelRowSchema), frugal: z.array(fuelRealModelRowSchema) }),
    diesel: z.object({ thirsty: z.array(fuelRealModelRowSchema), frugal: z.array(fuelRealModelRowSchema) })
  }),
  /** Plug-in hybrid models with the most vehicles, and the all-PHEV electric share. */
  phev: z.object({ electricShare: num, models: z.array(fuelRealModelRowSchema) }),
  /** Models behind the boards. */
  rankedModels: z.number().int()
})
export type FuelRealOverview = z.infer<typeof fuelRealOverviewSchema>
