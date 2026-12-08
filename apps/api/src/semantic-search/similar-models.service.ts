import { Inject, Injectable } from '@nestjs/common'
import { EMBEDDING_MODEL } from '@carplates/ai'
import { aiChunks } from '@carplates/db'
import type { SimilarModelsQuery, SimilarModelsResponse } from '@carplates/shared'
import { and, asc, eq } from 'drizzle-orm'

import { DbService } from '../db/db.service.js'
import { catalogModelDocId, toSimilarModels } from './helpers.js'
import { SemanticSearchService } from './semantic-search.service.js'

/** Neighbours fetched per model: catalog chunks also hold make docs and extra chunks, which `toSimilarModels` drops. */
const CANDIDATE_LIMIT = 20

@Injectable()
export class SimilarModelsService {
  constructor(
    @Inject(DbService) private readonly dbService: DbService,
    @Inject(SemanticSearchService) private readonly semantic: SemanticSearchService
  ) {}

  /** The model's own catalog chunk is the query vector: no embedding run, so it is cheap and needs no model on disk. */
  async similar(query: SimilarModelsQuery): Promise<SimilarModelsResponse> {
    const docId = catalogModelDocId(query.make, query.model)
    const [own] = await this.dbService.db
      .select({ embedding: aiChunks.embedding })
      .from(aiChunks)
      .where(
        and(
          eq(aiChunks.source, 'catalog'),
          eq(aiChunks.docId, docId),
          eq(aiChunks.lang, query.lang),
          eq(aiChunks.model, EMBEDDING_MODEL)
        )
      )
      .orderBy(asc(aiChunks.id))
      .limit(1)
    const base = { make: query.make, model: query.model, lang: query.lang }
    if (!own) return { ...base, models: [] }

    const rows = await this.semantic.nearestChunks(own.embedding, {
      q: docId,
      lang: query.lang,
      source: 'catalog',
      limit: CANDIDATE_LIMIT
    })
    return { ...base, models: toSimilarModels(rows, docId, query.limit) }
  }
}
