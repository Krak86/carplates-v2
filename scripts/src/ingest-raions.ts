/**
 * Loads the raion shapes and the KOATUU crosswalk (see raion-load.ts).
 *
 *   pnpm ingest:raions:csv
 */
import { createDb } from '@carplates/db'

import { loadRaionReference } from './raion-load.js'

async function main(): Promise<void> {
  const { db, close } = createDb()
  try {
    await loadRaionReference(db)
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
