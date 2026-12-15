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

/** `/api/fuel`: the label estimate (unchanged) plus the optional OBFCM block. Clients that parse with `fuelEconomyResponseSchema` simply do not see `realWorld`. */
export const fuelEconomyWithRealResponseSchema = fuelEconomyResponseSchema.extend({
  realWorld: fuelRealWorldSchema.nullable().optional()
})
export type FuelEconomyWithRealResponse = z.infer<typeof fuelEconomyWithRealResponseSchema>
