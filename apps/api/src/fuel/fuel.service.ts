import { Inject, Injectable } from '@nestjs/common'
import { fuelEconomy, fuelRealWorld } from '@carplates/db'
import {
  MAX_YEAR_GAP,
  makeKey,
  matchModelRows,
  modelKey,
  selectFuelCityHighway,
  selectFuelEstimate,
  selectFuelRealWorld
} from '@carplates/shared'
import type { FuelEconomyWithRealResponse } from '@carplates/shared'
import { and, between, eq } from 'drizzle-orm'

import { DbService } from '../db/db.service.js'

type Query = { make: string; model: string; year: number; fuel?: string; capacity?: number }

@Injectable()
export class FuelService {
  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  /**
   * Matching lives in `@carplates/shared` (`matchModelRows` + `selectFuelEstimate`, `selectFuelRealWorld`) — the stats rollup
   * uses the same code. `realWorld` is the EU OBFCM block (`pnpm ingest:obfcm`): null on a miss, the UI hides it.
   */
  async estimate(query: Query): Promise<FuelEconomyWithRealResponse> {
    const { make, model, year } = query
    const mk = makeKey(make)
    const mdl = modelKey(model)
    if (!mk || !mdl) return { make, model, year, estimate: null, realWorld: null, cityHighway: null }

    const { db } = this.dbService
    const [makeRows, realRows] = await Promise.all([
      db
        .select()
        .from(fuelEconomy)
        .where(
          and(eq(fuelEconomy.makeKey, mk), between(fuelEconomy.modelYear, year - MAX_YEAR_GAP, year + MAX_YEAR_GAP))
        ),
      // All years of the make: a car outside 2021-2023 gets the model-level roll-up (a few hundred rows per make at most).
      db.select().from(fuelRealWorld).where(eq(fuelRealWorld.makeKey, mk))
    ])

    const modelRows = matchModelRows(makeRows, mdl)
    const criteria = { year, fuel: query.fuel, capacity: query.capacity }
    const estimate = selectFuelEstimate(modelRows, criteria)
    const cityHighway = selectFuelCityHighway(modelRows, criteria)
    const realWorld = selectFuelRealWorld(realRows, mdl, { year, fuel: query.fuel, capacity: query.capacity })
    return { make, model, year, estimate, realWorld, cityHighway }
  }
}
