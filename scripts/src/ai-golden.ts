/**
 * Runs the golden queries (`ai-golden-set.ts`) against the vector index in `app.ai_chunks` and prints, per query, whether the
 * expected document is in the top hits and whether the search would say "not found", then the distance bands per source that the
 * cutoffs (`SEMANTIC_MISS_DISTANCE_BY_SOURCE`) and the help bonus must sit between. Read-only. Exit code 1 when a query fails
 * (a failure marked `known` does not count).
 *
 *   pnpm ai:golden            # dev DB (DATABASE_URL or the local default), needs the model in scripts/.cache/models
 *
 * Mirrors `SemanticSearchService.nearestChunks`: per source the nearest `candidateCount(8)` chunks of the query's language, one
 * hit per document. Run `pnpm ai:index` first so the index matches the corpus.
 */
import { aiChunks, createDb } from '@carplates/db'
import { EMBEDDING_MODEL, embed } from '@carplates/ai'
import { SEMANTIC_DEFAULT_SOURCES, SEMANTIC_MISS_DISTANCE_BY_SOURCE, SEMANTIC_SOURCE_BONUS } from '@carplates/shared'
import { and, cosineDistance, eq, sql } from 'drizzle-orm'
import { fileURLToPath } from 'node:url'
import { judge, summarize, type GoldenChunk } from './ai-golden-eval.js'
import { GOLDEN } from './ai-golden-set.js'

const MODEL_CACHE = fileURLToPath(new URL('../.cache/models', import.meta.url))
/** `candidateCount(8)` of the API: the default limit times four. */
const PER_SOURCE = 32

const log = (...m: unknown[]): void => {
  console.log(...m)
}

const fmt = (n: number | undefined): string => (n === undefined ? '-' : n.toFixed(4))

async function main(): Promise<void> {
  const { db, close } = createDb()
  try {
    const verdicts = []
    for (const query of GOLDEN) {
      const [vector] = await embed([query.q], 'query', { cacheDir: MODEL_CACHE })
      const distance = cosineDistance(aiChunks.embedding, vector!)
      const perSource = await Promise.all(
        SEMANTIC_DEFAULT_SOURCES.map(source =>
          db.transaction(async tx => {
            await tx.execute(sql`select set_config('hnsw.iterative_scan', 'relaxed_order', true)`)
            return tx
              .select({ docId: aiChunks.docId, source: aiChunks.source, distance: sql<number>`${distance}` })
              .from(aiChunks)
              .where(
                and(eq(aiChunks.lang, query.lang), eq(aiChunks.model, EMBEDDING_MODEL), eq(aiChunks.source, source))
              )
              .orderBy(distance)
              .limit(PER_SOURCE)
          })
        )
      )
      const chunks: GoldenChunk[] = perSource.flat().map(r => ({ ...r, distance: Number(r.distance) }))
      const verdict = judge(query, chunks)
      verdicts.push(verdict)
      const want = query.expect === 'miss' ? 'MISS' : query.expect.join(' | ')
      const flag = verdict.ok ? 'ok  ' : query.known ? 'know' : 'FAIL'
      log(
        `${flag} [${query.lang}] ${query.q}\n       want ${want}; miss=${verdict.miss}; top ${verdict.top.join(', ') || '-'}; ` +
          `best help ${fmt(verdict.best.help)} catalog ${fmt(verdict.best.catalog)} recall ${fmt(verdict.best.recall)}` +
          (verdict.expectedDistance === undefined ? '' : `; expected doc ${fmt(verdict.expectedDistance)}`)
      )
    }

    const s = summarize(verdicts)
    log(`\n${s.passed}/${s.total} passed, ${s.failed.length} failed, ${s.known.length} known`)
    log('source   cutoff   bonus   correct answers up to   off-topic from')
    for (const source of SEMANTIC_DEFAULT_SOURCES) {
      log(
        `${source.padEnd(8)} ${fmt(SEMANTIC_MISS_DISTANCE_BY_SOURCE[source])}   ${SEMANTIC_SOURCE_BONUS[source].toFixed(2)}    ` +
          `${fmt(s.positiveMax[source]).padEnd(22)}${fmt(s.negativeMin[source])}`
      )
    }
    log(
      'A cutoff must be >= "correct answers up to" and < "off-topic from"; a gap there means no single value separates them.'
    )
    if (s.failed.length > 0) process.exitCode = 1
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
