/**
 * Rebuilds the raion level of the /stats map (see raion-rollup.ts). Re-run after a registry ingest or a new crosswalk;
 * `db:refresh-derived` does it.
 *
 *   pnpm db:refresh-raion-stats
 */
import { createDb } from '@carplates/db'

import { rebuildRaionStats } from './raion-rollup.js'

async function main(): Promise<void> {
  const { db, close } = createDb()
  try {
    await rebuildRaionStats(db)
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
