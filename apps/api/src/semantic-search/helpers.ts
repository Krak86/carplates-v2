import {
  isSemanticMiss,
  rankedDistance,
  snippetOf,
  type SemanticHit,
  type SemanticSource,
  type SimilarModel
} from '@carplates/shared'

/** One candidate chunk of the vector query, best (smallest distance) first after {@link sortByDistance}. */
export type ChunkMatch = {
  id: number
  docId: string
  source: SemanticSource
  title: string
  url: string | null
  content: string
  /** Embedder id stored on the row. */
  model: string
  distance: number
}

/** Distance used for ranking: raw distance minus the source bonus (help outranks equally close catalog / recall noise). */
export const scoreOf = (row: ChunkMatch): number => rankedDistance(row.source, row.distance)

/** The HNSW scan with `relaxed_order` may return rows slightly out of order, and sources are merged, so the order is fixed here. */
export const sortByDistance = (rows: ChunkMatch[]): ChunkMatch[] => rows.toSorted((a, b) => scoreOf(a) - scoreOf(b))

/** One hit per document (its nearest chunk), nearest first, at most `limit`. A long law article or recall must not fill the list. */
export function toHits(rows: ChunkMatch[], limit: number): SemanticHit[] {
  const seen = new Set<string>()
  const hits: SemanticHit[] = []
  for (const row of sortByDistance(rows)) {
    if (seen.has(row.docId)) continue
    seen.add(row.docId)
    hits.push({
      docId: row.docId,
      source: row.source,
      title: row.title,
      snippet: snippetOf(row.content),
      url: row.url,
      distance: Math.round(row.distance * 1000) / 1000
    })
    if (hits.length === limit) break
  }
  return hits
}

/**
 * A recall doc links to the most common model it covers, which for a multi-model campaign is not the page the reader searched
 * from: in a search scoped to `forModel` (`<make>/<model>`) its recall hits link to that model's recalls section instead.
 */
export function scopeRecallLinks(hits: SemanticHit[], forModel: string | undefined): SemanticHit[] {
  if (!forModel) return hits
  return hits.map(h => (h.source === 'recall' && h.url ? { ...h, url: `/cars/${forModel}?section=recalls` } : h))
}

/** True when nothing was found or no candidate is within the cutoff of its own source (`SEMANTIC_MISS_DISTANCE_BY_SOURCE`). */
export const isMiss = (rows: readonly ChunkMatch[]): boolean => isSemanticMiss(rows)

/** How many candidate chunks to fetch for `limit` documents (several chunks of one document collapse into one hit). */
export const candidateCount = (limit: number): number => Math.min(limit * 4, 80)

/** Escapes `%`, `_` and the backslash so user text is a literal substring inside `ILIKE ... ESCAPE '\'` (the Postgres default). */
export const escapeLike = (text: string): string => text.replace(/[\\%_]/g, '\\$&')

/** `catalog/<make>/<model>` doc id of a model page (a make doc is `catalog/<make>`, which has no model to compare). */
export const catalogModelDocId = (make: string, model: string): string => `catalog/${make}/${model}`

/**
 * Neighbour models from catalog chunks: nearest first, one per model, only model docs (every one has a page), never the model
 * itself. Several chunks of one document and the make docs of the same source collapse or drop out here.
 */
export function toSimilarModels(rows: ChunkMatch[], selfDocId: string, limit: number): SimilarModel[] {
  const seen = new Set<string>([selfDocId])
  const models: SimilarModel[] = []
  for (const row of sortByDistance(rows)) {
    const [root, make, model, extra] = row.docId.split('/')
    if (root !== 'catalog' || !make || !model || extra !== undefined || seen.has(row.docId)) continue
    seen.add(row.docId)
    models.push({ make, model, title: row.title, distance: Math.round(row.distance * 1000) / 1000 })
    if (models.length === limit) break
  }
  return models
}
