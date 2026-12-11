import { z } from 'zod'

import { MOT_MAX_BANDS } from './mot.js'
import { isSovietPlate, isUaPlate, isVin } from './plate.js'

/**
 * `GET /api/search/semantic`: nearest chunks of the vector index (`app.ai_chunks`) for a free-text query. Own contract file:
 * online-only, never part of `schemas.ts` / the offline cache. New fields here are `.nullable().optional()`.
 * Plate / VIN text never comes here: the client sends it to the plate / VIN lookups first (`normalizePlate`).
 */

/** Corpus languages (the site languages); a query is searched in one language only, cross-language retrieval is not reliable. */
export const SEMANTIC_LANGS = ['ua', 'ru', 'en'] as const
export type SemanticLang = (typeof SEMANTIC_LANGS)[number]

/** Mirrors `AI_CHUNK_SOURCES` of `@carplates/db` (the CHECK in migrations 0107 / 0110). */
export const SEMANTIC_SOURCES = ['help', 'law', 'catalog', 'recall', 'mot'] as const
export type SemanticSource = (typeof SEMANTIC_SOURCES)[number]

/**
 * Sources an unfiltered search queries. `mot` (UK MOT common faults, A5b) is left out until its resolver and card exist (A5c / A5e):
 * its chunks are only reachable with `source=mot`, so the all-sources answer and its miss rule stay as they were.
 */
export const SEMANTIC_DEFAULT_SOURCES = SEMANTIC_SOURCES.filter(s => s !== 'mot')

export const SEMANTIC_MIN_QUERY_LENGTH = 2
export const SEMANTIC_MAX_QUERY_LENGTH = 200
export const DEFAULT_SEMANTIC_LIMIT = 8
export const MAX_SEMANTIC_LIMIT = 20

/** Same path for the API route and the client. */
export const SEMANTIC_SEARCH_PATH = '/api/search/semantic'

/** `<make>/<model>` catalog slugs, the same key `ai_chunks.models` stores. */
export const SEMANTIC_MODEL_KEY = /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/

export const semanticSearchQuerySchema = z
  .object({
    q: z
      .string()
      .transform(v => v.replace(/\s+/g, ' ').trim())
      .pipe(z.string().min(SEMANTIC_MIN_QUERY_LENGTH).max(SEMANTIC_MAX_QUERY_LENGTH)),
    lang: z.enum(SEMANTIC_LANGS),
    source: z.enum(SEMANTIC_SOURCES).optional(),
    /** Only chunks of documents covering this `<make>/<model>` (recalls A4b, `mot` A5c); needs `source=recall` or `mot`. */
    forModel: z.string().max(120).regex(SEMANTIC_MODEL_KEY).optional(),
    /** MOT mileage band (`MOT_BAND_EDGES_KM.car` index) of a `mot` document; needs `source=mot`. */
    band: z.coerce
      .number()
      .int()
      .min(0)
      .max(MOT_MAX_BANDS - 1)
      .optional(),
    limit: z.coerce.number().int().min(1).max(MAX_SEMANTIC_LIMIT).default(DEFAULT_SEMANTIC_LIMIT)
  })
  .refine(v => !v.forModel || v.source === 'recall' || v.source === 'mot', {
    message: 'forModel needs source=recall or mot',
    path: ['forModel']
  })
  .refine(v => v.band === undefined || v.source === 'mot', { message: 'band needs source=mot', path: ['band'] })
export type SemanticSearchQuery = z.infer<typeof semanticSearchQuerySchema>

export const semanticHitSchema = z.object({
  /** `help/<name>`, `catalog/<make>/<model>`, `recall/<rdw|ca>/<id>`: one hit per document (its best chunk). */
  docId: z.string(),
  source: z.enum(SEMANTIC_SOURCES),
  title: z.string(),
  /** First part of the matching chunk, plain text. */
  snippet: z.string(),
  /** In-app route (`/cars/:make/:model`, `...?section=recalls`, `/read/*`), null when the chunk has no page. */
  url: z.string().nullable(),
  /** Cosine distance, 0 = identical; about 0.10-0.18 is a good match, above `SEMANTIC_MISS_DISTANCE` is weak. */
  distance: z.number()
})
export type SemanticHit = z.infer<typeof semanticHitSchema>

/** What a `source=mot` search read from the query text (A5c): the model, the mileage and the band it filtered on. */
export const semanticResolvedSchema = z.object({
  /** `<make>/<model>` keys searched; empty = no known model in the query (a miss). */
  models: z.array(z.string()),
  km: z.number().nullable(),
  /** Band actually applied; null without mileage or when that band has no document for the model. */
  band: z.number().int().nullable(),
  /** The part of the query that was embedded. */
  symptoms: z.string()
})
export type SemanticResolved = z.infer<typeof semanticResolvedSchema>

export const semanticSearchResponseSchema = z.object({
  q: z.string(),
  lang: z.enum(SEMANTIC_LANGS),
  hits: z.array(semanticHitSchema),
  /** True when even the best hit is farther than `SEMANTIC_MISS_DISTANCE` (the UI shows "not found" first, hits as suggestions). */
  miss: z.boolean(),
  /** Only for `source=mot`: how the query was read. */
  resolved: semanticResolvedSchema.nullable().optional()
})
export type SemanticSearchResponse = z.infer<typeof semanticSearchResponseSchema>

/** Best distance above this = nothing really matches; the query is recorded in `app.search_misses`. Measured 2026-12-04 on the dev index (6026 chunks): on-topic queries ua / ru / en had a best distance of 0.100-0.176, off-topic text 0.189-0.215 (nonsense like "zzzz qqqq" 0.157 slips through). */
export const SEMANTIC_MISS_DISTANCE = 0.185

/**
 * Subtracted from a chunk's distance when ranking an all-sources search (the miss check uses `SEMANTIC_MISS_DISTANCE_BY_SOURCE`
 * on the raw distance, not this score). Help text is a few
 * dozen chunks next to thousands of catalog / recall chunks, whose boilerplate sits close to any generic question (2026-12-08:
 * "how do I check a VIN" returned only recalls). The distance shown to the user stays the raw one.
 */
export const SEMANTIC_SOURCE_BONUS: Record<SemanticSource, number> = {
  help: 0.03,
  law: 0,
  catalog: 0,
  recall: 0,
  mot: 0
}

/** Distance used for ranking: raw cosine distance minus the source bonus. */
export const rankedDistance = (source: SemanticSource, distance: number): number =>
  distance - SEMANTIC_SOURCE_BONUS[source]

/**
 * Per-source miss cutoff on the **raw** distance (A3d.3), set from `pnpm ai:golden` on 2026-12-08 (dev index, 34 queries): a
 * correct help answer was at most 0.1912 and an off-topic query had its nearest help chunk from 0.2000, so help is 0.195 (thin
 * margin: re-run the golden set after any corpus change). A correct catalog answer was at most 0.1451 (the typo "Volkswagen
 * Golff"), a correct recall answer 0.1284, and nonsense like "zzzz qqqq" reaches the catalog at 0.1579, so catalog / recall are
 * 0.152 (a thin band as well). `law` has no chunks yet and keeps the old global value.
 */
export const SEMANTIC_MISS_DISTANCE_BY_SOURCE: Record<SemanticSource, number> = {
  help: 0.195,
  law: SEMANTIC_MISS_DISTANCE,
  catalog: 0.152,
  recall: 0.152,
  // No distance separates a fault question from an off-topic one (A5a: 0.11-0.17 vs 0.16-0.23), so this is never a match by
  // distance: the miss rule of `mot` is "no known model in the query" (A5c).
  mot: 0
}

/** True when a chunk of this source is close enough (raw distance, inclusive) to count as a real match. */
export const isWithinCutoff = (source: SemanticSource, distance: number): boolean =>
  distance <= SEMANTIC_MISS_DISTANCE_BY_SOURCE[source]

/** A search is a miss when no candidate passes the cutoff of its own source (the candidates are all the chunks fetched). */
export const isSemanticMiss = (candidates: readonly { source: SemanticSource; distance: number }[]): boolean =>
  !candidates.some(c => isWithinCutoff(c.source, c.distance))

/** Longest snippet returned (characters, cut at a word). */
export const SEMANTIC_SNIPPET_LENGTH = 220

/**
 * Masks anything that looks like a plate or a VIN (the shared format checks, also when a plate is typed with spaces) and any
 * 6+ character mix of letters and digits, so a stored miss never holds a vehicle identifier.
 */
export function maskIdentifiers(text: string): string {
  const parts = text
    .split(/\s+/)
    .filter(Boolean)
    .map(token => {
      // Punctuation around a word ("aa1234bb?", "(WVW...)") is not part of the identifier, but is kept in the output.
      const m = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(token)!
      return { token, lead: m[1]!, core: m[2]!, trail: m[3]! }
    })
  const out: string[] = []
  for (let i = 0; i < parts.length;) {
    let width = 3
    while (
      width > 0 &&
      !isPlateOrVin(
        parts
          .slice(i, i + width)
          .map(p => p.core)
          .join('')
      )
    )
      width--
    if (width === 0 && isMixedToken(parts[i]!.core)) width = 1
    if (width > 0) out.push(`${parts[i]!.lead}***${parts[Math.min(i + width, parts.length) - 1]!.trail}`)
    else out.push(parts[i]!.token)
    i += Math.max(width, 1)
  }
  return out.join(' ')
}

const isPlateOrVin = (joined: string): boolean => isUaPlate(joined) || isSovietPlate(joined) || isVin(joined)

/** One 6+ character word that mixes letters and digits (a model name like "golf7" is shorter). */
const isMixedToken = (token: string): boolean =>
  token.length >= 6 && /\p{L}/u.test(token) && /\p{N}/u.test(token) && !/[^\p{L}\p{N}-]/u.test(token)

/** Query key of `app.search_misses`: case-folded, whitespace collapsed, identifiers masked. */
export function normalizeMissQuery(q: string): string {
  return maskIdentifiers(q.replace(/\s+/g, ' ').trim().toLowerCase()).slice(0, SEMANTIC_MAX_QUERY_LENGTH)
}

/** Cuts text to `max` characters at a word boundary (adds an ellipsis only when it cut). */
export function snippetOf(content: string, max = SEMANTIC_SNIPPET_LENGTH): string {
  const flat = content.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}...`
}
