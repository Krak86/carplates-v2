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
export const ADMIN_VECTOR_MISS_LABELS_PATH = '/api/admin/vectors/misses/labels'
export const ADMIN_VECTOR_MISS_PROMOTE_PATH = '/api/admin/vectors/misses/promote'
export const MAX_ADMIN_MISSES = 200
export const DEFAULT_ADMIN_MISSES = 100
/** Most rows one label / undo call may touch (a bulk selection). */
export const MAX_TRIAGE_BATCH = 200

/** Triage labels of a missed query (B3a). The digit keys 1-5 in the UI follow this order; the order is presentation only. */
export const TRIAGE_LABELS = ['off_topic', 'needs_chunk', 'needs_alias', 'real_fault', 'ignore'] as const
export type TriageLabel = (typeof TRIAGE_LABELS)[number]
export const triageLabelSchema = z.enum(TRIAGE_LABELS)

/** Labels a row may be promoted to the golden set with (a real gap, or an off-topic query that must stay a miss). */
export const PROMOTABLE_LABELS: readonly TriageLabel[] = ['off_topic', 'needs_chunk', 'needs_alias', 'real_fault']
export const GOLDEN_EXPECT_MISS = 'miss'
export const GOLDEN_EXPECT_MAX_LENGTH = 120

export const MISS_FILTER_LABELS = ['all', 'unlabeled', ...TRIAGE_LABELS] as const
export const MISS_SORTS = ['seen', 'hits', 'best'] as const
export type MissSort = (typeof MISS_SORTS)[number]

export const adminVectorMissesQuerySchema = z.object({
  label: z.enum(MISS_FILTER_LABELS).default('all'),
  lang: z.enum(SEMANTIC_LANGS).optional(),
  minHits: z.coerce.number().int().min(1).max(100000).default(1),
  sort: z.enum(MISS_SORTS).default('seen'),
  limit: z.coerce.number().int().min(1).max(MAX_ADMIN_MISSES).default(DEFAULT_ADMIN_MISSES)
})
export type AdminVectorMissesQuery = z.infer<typeof adminVectorMissesQuerySchema>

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
  lastSeen: z.string(),
  triageLabel: triageLabelSchema.nullable().optional(),
  triagedAt: z.string().nullable().optional(),
  /** Set = waiting for `pnpm ai:golden:export`. */
  promotedAt: z.string().nullable().optional(),
  promoteExpect: z.string().nullable().optional(),
  /** `docId` of the chunk that was nearest when the miss was recorded (default for "expect" when promoting); gone after a reindex. */
  nearestDocId: z.string().nullable().optional()
})
export type AdminVectorMiss = z.infer<typeof adminVectorMissSchema>

export const adminVectorMissesResponseSchema = z.object({ misses: z.array(adminVectorMissSchema) })
export type AdminVectorMissesResponse = z.infer<typeof adminVectorMissesResponseSchema>

const missKey = { queryNorm: z.string().min(1).max(SEMANTIC_MAX_QUERY_LENGTH), lang: z.enum(SEMANTIC_LANGS) }

/** `PUT labels`: one label per row (`null` clears). Covers one row, a bulk selection and undo (previous labels). */
export const adminMissLabelsRequestSchema = z.object({
  items: z
    .array(z.object({ ...missKey, label: triageLabelSchema.nullable() }))
    .min(1)
    .max(MAX_TRIAGE_BATCH)
})
export type AdminMissLabelsRequest = z.infer<typeof adminMissLabelsRequestSchema>

/** `PUT promote`: `expect` = docId prefix or 'miss' puts the row on the export list, `null` takes it off. */
export const adminMissPromoteRequestSchema = z.object({
  ...missKey,
  expect: z.string().trim().min(1).max(GOLDEN_EXPECT_MAX_LENGTH).nullable()
})
export type AdminMissPromoteRequest = z.infer<typeof adminMissPromoteRequestSchema>

export const adminMissUpdateResponseSchema = z.object({ updated: z.number() })
export type AdminMissUpdateResponse = z.infer<typeof adminMissUpdateResponseSchema>
