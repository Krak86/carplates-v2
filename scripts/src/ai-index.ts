/**
 * Builds the vector index of the AI corpus into `app.ai_chunks` (docs/ai-chat-plan.md section 4). Hash-based and idempotent:
 * only new or changed text is embedded (locally, `@carplates/ai`), rows whose text disappeared are deleted, the embedder id is
 * stored per row. Touches only `app.ai_chunks`, and only the sources this run manages, never `registry.*`.
 *
 *   pnpm ai:index              # index help, catalog, recall and mot
 *   pnpm ai:index --dry-run    # read the table and print the plan, embed and write nothing
 *
 * Not on a cron: run it after the corpus changes and as a deploy step. A source is added to `PROVIDERS` by the box that builds it
 * (help, catalog, recall, mot so far; law is still missing); a source without a provider is never deleted from.
 */
import { aiChunks, createDb, type AiChunkSource, type Db } from '@carplates/db'
import { EMBEDDING_MODEL, embed } from '@carplates/ai'
import { inArray, sql } from 'drizzle-orm'
import { fileURLToPath } from 'node:url'
import { docToChunks, loadHelpDocs, planIndex, plateRegionDocs, type CorpusChunk } from './ai-corpus.js'
import { loadCatalogDocs, loadMotDocs, loadRecallDocs } from './ai-sources.js'

const CORPUS_DIR = fileURLToPath(new URL('../seed-data/ai-corpus', import.meta.url))
const MODEL_CACHE = fileURLToPath(new URL('../.cache/models', import.meta.url))
const EMBED_BATCH = 16
const DB_BATCH = 200

/** Sources this job rebuilds completely; the chunks of a source are the whole truth for it. */
const PROVIDERS: { source: AiChunkSource; load: (db: Db) => Promise<CorpusChunk[]> }[] = [
  {
    source: 'help',
    load: async () => [...(await loadHelpDocs(CORPUS_DIR)), ...plateRegionDocs()].flatMap(docToChunks)
  },
  { source: 'catalog', load: async db => (await loadCatalogDocs(db)).flatMap(docToChunks) },
  { source: 'recall', load: async db => (await loadRecallDocs(db)).flatMap(docToChunks) },
  { source: 'mot', load: async db => (await loadMotDocs(db)).flatMap(docToChunks) }
]

const log = (...m: unknown[]): void => {
  console.log(...m)
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run')
  const managed = PROVIDERS.map(p => p.source)
  const { db, close } = createDb()
  try {
    const wanted = (await Promise.all(PROVIDERS.map(p => p.load(db)))).flat()
    for (const source of managed) log(`  ${source}: ${wanted.filter(c => c.source === source).length} chunk(s)`)
    log(`corpus: ${wanted.length} chunk(s) from ${managed.join(', ')}`)

    const existing = await db
      .select({
        contentHash: aiChunks.contentHash,
        model: aiChunks.model,
        title: aiChunks.title,
        url: aiChunks.url,
        models: aiChunks.models
      })
      .from(aiChunks)
      .where(inArray(aiChunks.source, managed))
    const plan = planIndex(wanted, existing, EMBEDDING_MODEL)
    log(
      `plan: embed ${plan.embed.length}, retitle ${plan.retitle.length}, delete ${plan.deleteHashes.length}, unchanged ${plan.unchanged}`
    )
    if (dryRun) {
      log('dry-run: nothing embedded or written')
      return
    }

    for (let i = 0; i < plan.embed.length; i += EMBED_BATCH) {
      const batch = plan.embed.slice(i, i + EMBED_BATCH)
      const vectors = await embed(
        batch.map(c => c.content),
        'passage',
        { cacheDir: MODEL_CACHE }
      )
      await db
        .insert(aiChunks)
        .values(
          batch.map((c, n) => ({
            source: c.source,
            docId: c.docId,
            lang: c.lang,
            title: c.title,
            url: c.url,
            models: c.models,
            content: c.content,
            contentHash: c.contentHash,
            model: EMBEDDING_MODEL,
            embedding: vectors[n]!
          }))
        )
        .onConflictDoUpdate({
          target: aiChunks.contentHash,
          set: {
            title: sql`excluded.title`,
            url: sql`excluded.url`,
            models: sql`excluded.models`,
            model: sql`excluded.model`,
            embedding: sql`excluded.embedding`,
            updatedAt: sql`now()`
          }
        })
      log(`embedded ${Math.min(i + EMBED_BATCH, plan.embed.length)}/${plan.embed.length}`)
    }

    for (const c of plan.retitle) {
      await db
        .update(aiChunks)
        .set({ title: c.title, url: c.url, models: c.models, updatedAt: sql`now()` })
        .where(sql`${aiChunks.contentHash} = ${c.contentHash}`)
    }

    for (let i = 0; i < plan.deleteHashes.length; i += DB_BATCH) {
      await db.delete(aiChunks).where(inArray(aiChunks.contentHash, plan.deleteHashes.slice(i, i + DB_BATCH)))
    }
    log('done')
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
