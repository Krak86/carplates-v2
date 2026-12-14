import { vinFlags } from '@carplates/db'
import { VIN_FLAGS } from '@carplates/shared'
import type { VinFlag } from '@carplates/shared'
import { eq } from 'drizzle-orm'

import type { DbService } from '../db/db.service.js'

const KNOWN: readonly string[] = VIN_FLAGS

/** Known flags in a stored list (a flag a newer build added is dropped), null when there are none. */
export function knownFlags(stored: readonly string[] | null | undefined): VinFlag[] | null {
  const flags = (stored ?? []).filter((f): f is VinFlag => KNOWN.includes(f))
  return flags.length > 0 ? flags : null
}

/** The consistency flags of one VIN (`registry.vin_flags`, rebuilt with the registry), null when it has none or no VIN. */
export async function lookupVinFlags(dbService: DbService, vin: string | null | undefined): Promise<VinFlag[] | null> {
  if (!vin) return null
  const [row] = await dbService.db
    .select({ flags: vinFlags.flags })
    .from(vinFlags)
    .where(eq(vinFlags.vin, vin.toUpperCase()))
    .limit(1)
  return knownFlags(row?.flags)
}
