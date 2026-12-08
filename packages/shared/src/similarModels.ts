import { z } from 'zod'

import { catalogSlugSchema } from './catalog.js'
import { SEMANTIC_LANGS } from './semanticSearch.js'

/**
 * `GET /api/search/semantic/similar`: the catalog models nearest to one model in the vector index (A4a). Own contract file:
 * online-only, never part of `schemas.ts` / the offline cache. New fields here are `.nullable().optional()`.
 */

/** Same path for the API route and the client; under the semantic prefix so the edge purge covers it. */
export const SIMILAR_MODELS_PATH = '/api/search/semantic/similar'

export const DEFAULT_SIMILAR_LIMIT = 6
export const MAX_SIMILAR_LIMIT = 12

export const similarModelsQuerySchema = z.object({
  make: catalogSlugSchema,
  model: catalogSlugSchema,
  /** Neighbours are searched in the page language only, like the free-text search. */
  lang: z.enum(SEMANTIC_LANGS),
  limit: z.coerce.number().int().min(1).max(MAX_SIMILAR_LIMIT).default(DEFAULT_SIMILAR_LIMIT)
})
export type SimilarModelsQuery = z.infer<typeof similarModelsQuerySchema>

export const similarModelSchema = z.object({
  make: z.string(),
  model: z.string(),
  /** Display name of the model (the catalog chunk title, e.g. "Volkswagen Golf"). */
  title: z.string(),
  /** Cosine distance, 0 = identical. */
  distance: z.number()
})
export type SimilarModel = z.infer<typeof similarModelSchema>

export const similarModelsResponseSchema = z.object({
  make: z.string(),
  model: z.string(),
  lang: z.enum(SEMANTIC_LANGS),
  /** Nearest first; empty when the model has no indexed document yet. Every entry has a catalog page (`catalogPath`). */
  models: z.array(similarModelSchema)
})
export type SimilarModelsResponse = z.infer<typeof similarModelsResponseSchema>
