import { z } from 'zod'

import {
  DEFAULT_SEMANTIC_LIMIT,
  MAX_SEMANTIC_LIMIT,
  SEMANTIC_LANGS,
  SEMANTIC_MAX_QUERY_LENGTH,
  SEMANTIC_MIN_QUERY_LENGTH,
  SEMANTIC_SOURCES
} from './semanticSearch.js'

/**
 * Admin "Vectors" tab (`GET /api/admin/vectors`, `GET /api/admin/vectors/misses`): raw retrieval for debugging the vector index.
 * Own contract file: admin-only, never part of `schemas.ts` / the offline cache. New fields here are `.nullable().optional()`.
 */

export const ADMIN_VECTORS_PATH = '/api/admin/vectors'
export const ADMIN_VECTOR_MISSES_PATH = '/api/admin/vectors/misses'
export const MAX_ADMIN_MISSES = 50

export const adminVectorsQuerySchema = z.object({
  q: z
    .string()
    .transform(v => v.replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(SEMANTIC_MIN_QUERY_LENGTH).max(SEMANTIC_MAX_QUERY_LENGTH)),
  lang: z.enum(SEMANTIC_LANGS),
  source: z.enum(SEMANTIC_SOURCES).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_SEMANTIC_LIMIT).default(DEFAULT_SEMANTIC_LIMIT)
})
export type AdminVectorsQuery = z.infer<typeof adminVectorsQuerySchema>

const chunkBase = {
  chunkId: z.number(),
  docId: z.string(),
  source: z.enum(SEMANTIC_SOURCES),
  title: z.string(),
  snippet: z.string(),
  url: z.string().nullable()
}

/** One raw chunk (no per-document collapse, unlike the public endpoint). */
export const adminVectorHitSchema = z.object({
  ...chunkBase,
  /** 1-based position by distance. */
  rank: z.number(),
  /** Raw cosine distance (0 = identical), not rounded to the public 3 digits. */
  distance: z.number(),
  /** Distance after the source bonus (`rankedDistance`): what the ranking and the cutoff use. Missing = same as `distance`. */
  score: z.number().nullable().optional(),
  /** Embedder id stored on the row. */
  model: z.string()
})
export type AdminVectorHit = z.infer<typeof adminVectorHitSchema>

/** A chunk whose title or content contains the query text (plain `ILIKE`, same language and source filter). */
export const adminIlikeHitSchema = z.object(chunkBase)
export type AdminIlikeHit = z.infer<typeof adminIlikeHitSchema>

export const adminVectorsResponseSchema = z.object({
  q: z.string(),
  lang: z.enum(SEMANTIC_LANGS),
  /** Model the query was embedded with (rows of another model are not searched). */
  model: z.string(),
  /** `SEMANTIC_MISS_DISTANCE` at the api's version. */
  missDistance: z.number(),
  /** True when the best hit is past the cutoff or there is none (the public endpoint would answer `miss`). */
  wouldMiss: z.boolean(),
  hits: z.array(adminVectorHitSchema),
  ilike: z.array(adminIlikeHitSchema)
})
export type AdminVectorsResponse = z.infer<typeof adminVectorsResponseSchema>

/** A row of `app.search_misses` (query text is already masked; there is no IP or user id). */
export const adminVectorMissSchema = z.object({
  queryNorm: z.string(),
  lang: z.enum(SEMANTIC_LANGS),
  hits: z.number(),
  bestScore: z.number().nullable(),
  lastSeen: z.string()
})
export type AdminVectorMiss = z.infer<typeof adminVectorMissSchema>

export const adminVectorMissesResponseSchema = z.object({ misses: z.array(adminVectorMissSchema) })
export type AdminVectorMissesResponse = z.infer<typeof adminVectorMissesResponseSchema>
