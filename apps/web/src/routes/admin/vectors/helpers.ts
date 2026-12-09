import { z } from 'zod'
import {
  SEMANTIC_LANGS,
  SEMANTIC_MAX_QUERY_LENGTH,
  SEMANTIC_MIN_QUERY_LENGTH,
  SEMANTIC_SOURCES,
  SEMANTIC_MISS_DISTANCE_BY_SOURCE,
  isWithinCutoff
} from '@carplates/shared'
import type { SemanticLang, SemanticSource } from '@carplates/shared'

export const DEFAULT_VECTOR_LANG: SemanticLang = 'ua'

export type VectorFilters = {
  q: string
  lang: SemanticLang
  source?: SemanticSource
}

/** URL search params are user-editable, so every value is validated and falls back to "unset". */
export function parseFilters(params: URLSearchParams): VectorFilters {
  const source = z.enum(SEMANTIC_SOURCES).safeParse(params.get('source'))
  return {
    q: (params.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, SEMANTIC_MAX_QUERY_LENGTH),
    lang: z
      .enum(SEMANTIC_LANGS)
      .catch(DEFAULT_VECTOR_LANG)
      .parse(params.get('lang') ?? undefined),
    source: source.success ? source.data : undefined
  }
}

/** The endpoint needs 2+ characters; shorter text only fills the field. */
export const canSearch = (q: string): boolean => q.trim().length >= SEMANTIC_MIN_QUERY_LENGTH

/** Past the cutoff of its own source (raw distance, strict `>`) = the public endpoint would not call this chunk a match. */
export const isPastCutoff = (source: SemanticSource, distance: number): boolean => !isWithinCutoff(source, distance)

/** Cutoff of the best hit's own source (the one the miss verdict is judged by), `-` when there is no hit. */
export const summaryCutoff = (best: { source: SemanticSource } | undefined): string =>
  best ? String(SEMANTIC_MISS_DISTANCE_BY_SOURCE[best.source]) : '-'

/** Raw distance, 4 decimals (the public endpoint shows 3). */
export const formatDistance = (distance: number): string => distance.toFixed(4)

/** Chunk ids the plain ILIKE search also found, to mark overlap between the two lists. */
export const ilikeChunkIds = (ilike: ReadonlyArray<{ chunkId: number }>): Set<number> =>
  new Set(ilike.map(hit => hit.chunkId))

/** `YYYY-MM-DD HH:mm` in the browser's zone, the raw text when the date is invalid. */
export function formatSeen(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
