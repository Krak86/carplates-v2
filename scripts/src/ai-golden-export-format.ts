import { GOLDEN_EXPECT_MISS } from '@carplates/shared'
import type { GoldenQuery } from './ai-golden-set.js'

/** A promoted row of `app.search_misses` (B3a). The query is already masked by the API; `expect` = docId prefix or `miss`. */
export type PromotedMiss = {
  queryNorm: string
  lang: 'ua' | 'ru' | 'en'
  promoteExpect: string
  triageLabel: string | null
  hits: number
}

/** Rows to paste: a masked query (`***`) cannot be replayed, and a query already in the golden set is a duplicate. */
export function selectExportable(
  rows: readonly PromotedMiss[],
  existing: readonly Pick<GoldenQuery, 'q' | 'lang'>[]
): { entries: PromotedMiss[]; skippedMasked: PromotedMiss[]; skippedKnown: PromotedMiss[] } {
  const known = new Set(existing.map(g => `${g.lang}|${g.q.toLowerCase()}`))
  const entries: PromotedMiss[] = []
  const skippedMasked: PromotedMiss[] = []
  const skippedKnown: PromotedMiss[] = []
  for (const row of rows) {
    if (row.queryNorm.includes('***')) skippedMasked.push(row)
    else if (known.has(`${row.lang}|${row.queryNorm.toLowerCase()}`)) skippedKnown.push(row)
    else entries.push(row)
  }
  return { entries, skippedMasked, skippedKnown }
}

const quote = (text: string): string => `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`

/** One ready-to-paste line of `GOLDEN` (single quotes, `expect` as an array of prefixes or the string 'miss'). */
export function formatGoldenEntry(row: PromotedMiss): string {
  const prefixes = row.promoteExpect
    .split(',')
    .map(p => p.trim())
    .filter(Boolean)
  const expect =
    row.promoteExpect.trim() === GOLDEN_EXPECT_MISS ? quote(GOLDEN_EXPECT_MISS) : `[${prefixes.map(quote).join(', ')}]`
  return `  { q: ${quote(row.queryNorm)}, lang: '${row.lang}', expect: ${expect} }, // ${row.triageLabel ?? 'unlabeled'}, seen ${row.hits}x`
}
