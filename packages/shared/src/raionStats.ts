import { z } from 'zod'

const countSchema = z.number().int().nonnegative()
const entrySchema = z.object({ value: z.string(), n: countSchema })

export const raionStatsQuerySchema = z.object({ oblast: z.string().trim().min(1).max(60).optional() })
export type RaionStatsQuery = z.infer<typeof raionStatsQuerySchema>

/**
 * GET /api/stats/raions: passenger cars per 2020 raion of the registration address (data to the end of 2025), with the top
 * models (up to 5) and fuel classes (cells under 10 are left out), the raion's road hazard sections of `hazardYear` and its
 * Prozorro.Sale car lots. `oblast` / `raion` are the names of `ukraine-alarm-raions.geojson`. `unresolved` / `noCode` are
 * cars that could not be placed (unknown code, no code); they are the same whatever `oblast` filter is used.
 */
export const raionStatsResponseSchema = z.object({
  hazardYear: z.number().int().nullable(),
  unresolved: countSchema,
  noCode: countSchema,
  raions: z.array(
    z.object({
      oblast: z.string(),
      raion: z.string(),
      fleet: countSchema,
      models: z.array(entrySchema),
      fuels: z.array(entrySchema),
      hazards: countSchema,
      concentrations: countSchema,
      auctions: countSchema
    })
  )
})
export type RaionStatsResponse = z.infer<typeof raionStatsResponseSchema>
export type RaionStats = RaionStatsResponse['raions'][number]
