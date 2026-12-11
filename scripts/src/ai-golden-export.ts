/**
 * Prints the missed queries promoted in the admin Vectors tab (B3a triage queue) as ready-to-paste `GOLDEN` entries for
 * `ai-golden-set.ts`. Read-only: it neither writes the file nor clears the promotion mark, the owner reviews and pastes by hand
 * (then re-runs `pnpm ai:golden`). Queries that are masked (`***`) or already in the set are listed and skipped.
 *
 *   pnpm ai:golden:export   # dev DB (DATABASE_URL or the local default)
 */
import { createDb, searchMisses } from '@carplates/db'
import { and, asc, isNotNull } from 'drizzle-orm'
import { formatGoldenEntry, selectExportable, type PromotedMiss } from './ai-golden-export-format.js'
import { GOLDEN } from './ai-golden-set.js'

const log = (...m: unknown[]): void => {
  console.log(...m)
}

async function main(): Promise<void> {
  const { db, close } = createDb()
  try {
    const rows = await db
      .select({
        queryNorm: searchMisses.queryNorm,
        lang: searchMisses.lang,
        promoteExpect: searchMisses.promoteExpect,
        triageLabel: searchMisses.triageLabel,
        hits: searchMisses.hits
      })
      .from(searchMisses)
      .where(and(isNotNull(searchMisses.promotedAt), isNotNull(searchMisses.promoteExpect)))
      .orderBy(asc(searchMisses.lang), asc(searchMisses.promotedAt))
    const promoted: PromotedMiss[] = rows.map(r => ({ ...r, promoteExpect: r.promoteExpect ?? '' }))
    const { entries, skippedMasked, skippedKnown } = selectExportable(promoted, GOLDEN)
    log(
      `Promoted: ${promoted.length}. To paste: ${entries.length}. Masked: ${skippedMasked.length}. Already in the set: ${skippedKnown.length}.`
    )
    if (entries.length > 0) {
      log('\n// Paste into GOLDEN in scripts/src/ai-golden-set.ts, then run pnpm ai:golden\n')
      for (const entry of entries) log(formatGoldenEntry(entry))
    }
    for (const row of skippedMasked) log(`// skipped (masked, cannot be replayed): ${row.lang} "${row.queryNorm}"`)
    for (const row of skippedKnown) log(`// skipped (already in the golden set): ${row.lang} "${row.queryNorm}"`)
  } finally {
    await close()
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
