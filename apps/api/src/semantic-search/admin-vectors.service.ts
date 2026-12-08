import { Inject, Injectable } from '@nestjs/common'
import { EMBEDDING_MODEL } from '@carplates/ai'
import { aiChunks, searchMisses } from '@carplates/db'
import {
  MAX_ADMIN_MISSES,
  SEMANTIC_MISS_DISTANCE,
  snippetOf,
  type AdminIlikeHit,
  type AdminVectorMissesResponse,
  type AdminVectorsQuery,
  type AdminVectorsResponse
} from '@carplates/shared'
import { and, desc, eq, ilike, or } from 'drizzle-orm'

import { DbService } from '../db/db.service.js'
import { EmbedderService } from './embedder.service.js'
import { escapeLike, isMiss, scoreOf, sortByDistance } from './helpers.js'
import { SemanticSearchService } from './semantic-search.service.js'

/** Debug view of the vector index for the admin "Vectors" tab. Retrieval itself is `SemanticSearchService.nearestChunks`. */
@Injectable()
export class AdminVectorsService {
  constructor(
    @Inject(DbService) private readonly dbService: DbService,
    @Inject(EmbedderService) private readonly embedder: EmbedderService,
    @Inject(SemanticSearchService) private readonly semantic: SemanticSearchService
  ) {}

  /** Raw nearest chunks (no per-document collapse, unrounded distance, no miss recording) next to a plain `ILIKE` list. */
  async inspect(query: AdminVectorsQuery): Promise<AdminVectorsResponse> {
    const vector = await this.embedder.embedQuery(query.q)
    const [rows, ilikeHits] = await Promise.all([this.semantic.nearestChunks(vector, query), this.ilikeChunks(query)])
    const sorted = sortByDistance(rows).slice(0, query.limit)
    return {
      q: query.q,
      lang: query.lang,
      model: EMBEDDING_MODEL,
      missDistance: SEMANTIC_MISS_DISTANCE,
      wouldMiss: isMiss(sorted[0] && scoreOf(sorted[0])),
      hits: sorted.map((row, i) => ({
        rank: i + 1,
        chunkId: row.id,
        docId: row.docId,
        source: row.source,
        title: row.title,
        snippet: snippetOf(row.content),
        url: row.url,
        distance: row.distance,
        score: scoreOf(row),
        model: row.model
      })),
      ilike: ilikeHits
    }
  }

  /** Plain substring match over title and content, same language and source filter, for comparison with the vector hits. */
  private async ilikeChunks(query: AdminVectorsQuery): Promise<AdminIlikeHit[]> {
    const pattern = `%${escapeLike(query.q)}%`
    const rows = await this.dbService.db
      .select({
        chunkId: aiChunks.id,
        docId: aiChunks.docId,
        source: aiChunks.source,
        title: aiChunks.title,
        url: aiChunks.url,
        content: aiChunks.content
      })
      .from(aiChunks)
      .where(
        and(
          eq(aiChunks.lang, query.lang),
          or(ilike(aiChunks.title, pattern), ilike(aiChunks.content, pattern)),
          query.source ? eq(aiChunks.source, query.source) : undefined
        )
      )
      .orderBy(aiChunks.id)
      .limit(query.limit)
    return rows.map(({ content, ...row }) => ({ ...row, snippet: snippetOf(content) }))
  }

  /** Newest corpus gaps first. Only the masked query text, language and counters are exposed. */
  async misses(): Promise<AdminVectorMissesResponse> {
    const rows = await this.dbService.db
      .select({
        queryNorm: searchMisses.queryNorm,
        lang: searchMisses.lang,
        hits: searchMisses.hits,
        bestScore: searchMisses.bestScore,
        lastSeen: searchMisses.lastSeen
      })
      .from(searchMisses)
      .orderBy(desc(searchMisses.lastSeen))
      .limit(MAX_ADMIN_MISSES)
    return { misses: rows.map(row => ({ ...row, lastSeen: row.lastSeen.toISOString() })) }
  }
}
