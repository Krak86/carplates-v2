import { vinPatterns } from '@carplates/db'
import type { VinPattern } from '@carplates/shared'
import { eq } from 'drizzle-orm'

import type { DbService } from '../db/db.service.js'

/** The registry-learned description of a VIN's first 8 characters (`registry.vin_patterns`), null when the prefix is unknown or too mixed. */
export async function lookupVinPattern(dbService: DbService, vin: string): Promise<VinPattern | null> {
  const [row] = await dbService.db
    .select()
    .from(vinPatterns)
    .where(eq(vinPatterns.pattern, vin.slice(0, 8).toUpperCase()))
    .limit(1)
  if (!row) return null
  return {
    n: row.n,
    brand: row.brand,
    model: row.model,
    modelShare: row.modelShare,
    fuel: row.fuel,
    capacity: row.capacity,
    powerKw: row.powerKw,
    body: row.body,
    yearMin: row.yearMin,
    yearMax: row.yearMax,
    specShare: row.specShare
  }
}
