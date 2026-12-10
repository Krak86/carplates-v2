import { Inject, Injectable, Logger } from '@nestjs/common'
import { EMBEDDING_MODEL } from '@carplates/ai'
import { aiChunks, searchMisses } from '@carplates/db'
import {
  normalizeMissQuery,
  resolveMotQuery,
  SEMANTIC_DEFAULT_SOURCES,
  stripMileage,
  type SemanticSearchQuery,
  type SemanticSearchResponse,
  type SemanticSource
} from '@carplates/shared'
import { and, arrayOverlaps, cosineDistance, eq, like, sql } from 'drizzle-orm'

import { DbService } from '../db/db.service.js'
import { EmbedderService } from './embedder.service.js'
import { candidateCount, isMiss, scopeRecallLinks, sortByDistance, toHits, type ChunkMatch } from './helpers.js'
import { MotLexiconService } from './mot-lexicon.service.js'

/** Narrowing of one source's candidates: documents covering any of `models`, and (`mot`) one mileage band. */
export type ChunkScope = { models: readonly string[] | null; band: number | null }

@Injectable()
export class SemanticSearchService {
  private readonly logger = new Logger(SemanticSearchService.name)

  constructor(
    @Inject(DbService) private readonly dbService: DbService,
    @Inject(EmbedderService) private readonly embedder: EmbedderService,
    @Inject(MotLexiconService) private readonly motLexicon: MotLexiconService
  ) {}

  /** Nearest documents for a free-text query, in the query's language only (cross-language retrieval is not reliable). */
  async search(query: SemanticSearchQuery): Promise<SemanticSearchResponse> {
    if (query.source === 'mot') return this.searchMot(query)
    const vector = await this.embedder.embedQuery(stripMileage(query.q))
    const rows = await this.nearestChunks(vector, query)
    const sorted = sortByDistance(rows)
    const hits = scopeRecallLinks(toHits(sorted, query.limit), query.forModel)
    const miss = isMiss(sorted)
    // A source filter narrows the corpus on purpose, so a weak answer then says nothing about a gap in it.
    if (miss && !query.source) this.recordMiss(query, sorted[0])
    return { q: query.q, lang: query.lang, hits, miss }
  }

  /**
   * UK MOT common faults (A5c): the model and the mileage are read from the text in code (the vector picks the model but not the
   * band, A5a) and become the filter; only the symptom words are embedded. No known model = a miss with no hits (no distance
   * separates a fault question from an off-topic one). A band the model has no document for (under 200 tests) is dropped and
   * `resolved.band` says so. `forModel` / `band` in the URL win over the text.
   */
  private async searchMot(query: SemanticSearchQuery): Promise<SemanticSearchResponse> {
    const parsed = resolveMotQuery(query.q, await this.motLexicon.get())
    const models = query.forModel ? [query.forModel] : parsed.models
    const wanted = query.band ?? parsed.band
    const resolved = { models, km: parsed.km, band: wanted, symptoms: parsed.symptoms }
    if (models.length === 0) return { q: query.q, lang: query.lang, hits: [], miss: true, resolved }
    const vector = await this.embedder.embedQuery(parsed.symptoms || query.q)
    let rows = await this.nearestChunks(vector, query, { models, band: wanted })
    let band = wanted
    if (rows.length === 0 && wanted !== null) {
      band = null
      rows = await this.nearestChunks(vector, query, { models, band })
    }
    const hits = toHits(sortByDistance(rows), query.limit)
    return { q: query.q, lang: query.lang, hits, miss: hits.length === 0, resolved: { ...resolved, band } }
  }

  /**
   * Candidates for a query: the one filtered source, or, without a filter, the nearest chunks of **each** source merged (the
   * caller ranks them with `sortByDistance`). One shared top-N would be filled by the thousands of catalog / recall chunks and
   * could leave the few dozen help chunks out of the pool altogether.
   */
  async nearestChunks(vector: number[], query: SemanticSearchQuery, scope?: ChunkScope): Promise<ChunkMatch[]> {
    const sources = query.source ? [query.source] : SEMANTIC_DEFAULT_SOURCES
    const at = scope ?? { models: query.forModel ? [query.forModel] : null, band: query.band ?? null }
    const perSource = await Promise.all(sources.map(source => this.nearestInSource(vector, query, source, at)))
    return perSource.flat()
  }

  /**
   * Chunks of one source nearest to the vector. A plain `WHERE lang = ...` over the HNSW index scans only `hnsw.ef_search` (40) candidates
   * and filters afterwards, which can leave nothing for a language; the iterative scan keeps scanning until `limit` rows pass
   * (`relaxed_order`: `strict_order` returned wrong rows here, the order is fixed in JS). Rows of another model are stale.
   */
  private nearestInSource(
    vector: number[],
    query: SemanticSearchQuery,
    source: SemanticSource,
    scope: ChunkScope
  ): Promise<ChunkMatch[]> {
    const distance = cosineDistance(aiChunks.embedding, vector)
    return this.dbService.db.transaction(async tx => {
      await tx.execute(sql`select set_config('hnsw.iterative_scan', 'relaxed_order', true)`)
      return tx
        .select({
          id: aiChunks.id,
          docId: aiChunks.docId,
          source: aiChunks.source,
          title: aiChunks.title,
          url: aiChunks.url,
          content: aiChunks.content,
          model: aiChunks.model,
          distance: sql<number>`${distance}`
        })
        .from(aiChunks)
        .where(
          and(
            eq(aiChunks.lang, query.lang),
            eq(aiChunks.model, EMBEDDING_MODEL),
            eq(aiChunks.source, source),
            scope.models ? arrayOverlaps(aiChunks.models, [...scope.models]) : undefined,
            scope.band !== null ? like(aiChunks.docId, `mot/%/b${scope.band}`) : undefined
          )
        )
        .orderBy(distance)
        .limit(candidateCount(query.limit))
    })
  }

  /** Fire-and-forget (like `MissedService`): never slows or fails the search. Only the masked, folded text is stored. */
  private recordMiss(query: SemanticSearchQuery, nearest: ChunkMatch | undefined): void {
    const queryNorm = normalizeMissQuery(query.q)
    this.dbService.db
      .insert(searchMisses)
      .values({
        queryNorm,
        lang: query.lang,
        bestScore: nearest?.distance ?? null,
        nearestChunkId: nearest?.id ?? null
      })
      .onConflictDoUpdate({
        target: [searchMisses.queryNorm, searchMisses.lang],
        set: {
          hits: sql`${searchMisses.hits} + 1`,
          lastSeen: sql`now()`,
          bestScore: nearest?.distance ?? null,
          nearestChunkId: nearest?.id ?? null
        }
      })
      .then(
        () => undefined,
        (err: Error) => this.logger.warn(`Failed to record a search miss: ${err.message}`)
      )
  }
}
