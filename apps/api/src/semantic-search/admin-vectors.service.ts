import { Inject, Injectable } from '@nestjs/common'
import { EMBEDDING_MODEL } from '@carplates/ai'
import { aiChunks, searchMisses } from '@carplates/db'
import {
  PROMOTABLE_LABELS,
  SEMANTIC_MISS_DISTANCE,
  snippetOf,
  type AdminIlikeHit,
  type AdminMissLabelsRequest,
  type AdminMissPromoteRequest,
  type AdminMissUpdateResponse,
  type AdminVectorMissesQuery,
  type AdminVectorMissesResponse,
  type TriageLabel,
  type AdminVectorsQuery,
  type AdminVectorsResponse
} from '@carplates/shared'
import { and, asc, desc, eq, gte, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'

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
      wouldMiss: isMiss(rows),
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

  /** Corpus gaps with their triage state. Only the masked query text, language, counters and labels are exposed. */
  async misses(query: AdminVectorMissesQuery): Promise<AdminVectorMissesResponse> {
    const labelFilter =
      query.label === 'all'
        ? undefined
        : query.label === 'unlabeled'
          ? isNull(searchMisses.triageLabel)
          : eq(searchMisses.triageLabel, query.label)
    const order = {
      seen: [desc(searchMisses.lastSeen)],
      hits: [desc(searchMisses.hits), desc(searchMisses.lastSeen)],
      // nearest first = the closest misses are the most fixable ones; no score sorts last
      best: [asc(sql`${searchMisses.bestScore} NULLS LAST`), desc(searchMisses.lastSeen)]
    }[query.sort]
    const rows = await this.dbService.db
      .select({
        queryNorm: searchMisses.queryNorm,
        lang: searchMisses.lang,
        hits: searchMisses.hits,
        bestScore: searchMisses.bestScore,
        lastSeen: searchMisses.lastSeen,
        triageLabel: searchMisses.triageLabel,
        triagedAt: searchMisses.triagedAt,
        promotedAt: searchMisses.promotedAt,
        promoteExpect: searchMisses.promoteExpect,
        nearestDocId: aiChunks.docId
      })
      .from(searchMisses)
      .leftJoin(aiChunks, eq(aiChunks.id, searchMisses.nearestChunkId))
      .where(
        and(
          labelFilter,
          query.lang ? eq(searchMisses.lang, query.lang) : undefined,
          gte(searchMisses.hits, query.minHits)
        )
      )
      .orderBy(...order)
      .limit(query.limit)
    return {
      misses: rows.map(row => ({
        ...row,
        lastSeen: row.lastSeen.toISOString(),
        triagedAt: row.triagedAt?.toISOString() ?? null,
        promotedAt: row.promotedAt?.toISOString() ?? null
      }))
    }
  }

  /** Sets (or clears) the label per row; one UPDATE per distinct label. A label that cannot be promoted drops the export mark. */
  async setLabels(request: AdminMissLabelsRequest): Promise<AdminMissUpdateResponse> {
    const groups = new Map<TriageLabel | null, SQL[]>()
    for (const { queryNorm, lang, label } of request.items) {
      const keys = groups.get(label) ?? []
      keys.push(sql`(${queryNorm}, ${lang})`)
      groups.set(label, keys)
    }
    let updated = 0
    await this.dbService.db.transaction(async tx => {
      for (const [label, keys] of groups) {
        const keep = label !== null && PROMOTABLE_LABELS.includes(label)
        const rows = await tx
          .update(searchMisses)
          .set({
            triageLabel: label,
            triagedAt: label === null ? null : new Date(),
            ...(keep ? {} : { promotedAt: null, promoteExpect: null })
          })
          .where(sql`(${searchMisses.queryNorm}, ${searchMisses.lang}) IN (${sql.join(keys, sql`, `)})`)
          .returning({ queryNorm: searchMisses.queryNorm })
        updated += rows.length
      }
    })
    return { updated }
  }

  /** Puts a labelled row on the golden-set export list (or takes it off). Only a promotable label qualifies. */
  async promote(request: AdminMissPromoteRequest): Promise<AdminMissUpdateResponse> {
    const key = and(eq(searchMisses.queryNorm, request.queryNorm), eq(searchMisses.lang, request.lang))
    const rows = await this.dbService.db
      .update(searchMisses)
      .set(
        request.expect === null
          ? { promotedAt: null, promoteExpect: null }
          : { promotedAt: new Date(), promoteExpect: request.expect }
      )
      .where(request.expect === null ? key : and(key, inArray(searchMisses.triageLabel, [...PROMOTABLE_LABELS])))
      .returning({ queryNorm: searchMisses.queryNorm })
    return { updated: rows.length }
  }
}
