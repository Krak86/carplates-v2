import { Inject, Injectable } from '@nestjs/common'
import { fuelRealWorld } from '@carplates/db'
import { buildFuelRealOverview, fuelRealYearRows, makeKey, matchModelRows, modelKey } from '@carplates/shared'
import type { FuelRealOverview, FuelRealYearsResponse } from '@carplates/shared'
import { eq } from 'drizzle-orm'

import { DbService } from '../db/db.service.js'

/** The overview reads ~3.6k rows and changes only on an OBFCM re-ingest: keep it in process for an hour. */
const OVERVIEW_TTL_MS = 60 * 60 * 1000

/** EU OBFCM real-world fuel data (`registry.fuel_real_world`): per-year rows of one model, and the fleet roll-ups. */
@Injectable()
export class RealWorldStatsService {
  private overviewCache: { at: number; value: Promise<FuelRealOverview> } | null = null

  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  /** Every registration year of the model (the make's rows through the same model rule as the result card); empty = a miss. */
  async years(make: string, model: string): Promise<FuelRealYearsResponse> {
    const mk = makeKey(make)
    const mdl = modelKey(model)
    if (!mk || !mdl) return { make, model, rows: [] }
    const rows = await this.dbService.db.select().from(fuelRealWorld).where(eq(fuelRealWorld.makeKey, mk))
    return { make, model, rows: fuelRealYearRows(matchModelRows(rows, mdl)) }
  }

  overview(): Promise<FuelRealOverview> {
    const now = Date.now()
    if (this.overviewCache && now - this.overviewCache.at < OVERVIEW_TTL_MS) return this.overviewCache.value
    const value = this.dbService.db
      .select()
      .from(fuelRealWorld)
      .then(rows => buildFuelRealOverview(rows))
    this.overviewCache = { at: now, value }
    // A failed read must not stay cached for an hour.
    value.catch(() => {
      if (this.overviewCache?.value === value) this.overviewCache = null
    })
    return value
  }
}
