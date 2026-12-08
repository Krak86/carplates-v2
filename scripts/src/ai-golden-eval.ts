import { isSemanticMiss, rankedDistance, SEMANTIC_SOURCES, type SemanticSource } from '@carplates/shared'
import { GOLDEN_TOP, sourceOfPrefix, type GoldenQuery } from './ai-golden-set.js'

/** One candidate chunk of a query (the nearest chunks of every source), raw cosine distance. */
export type GoldenChunk = { docId: string; source: SemanticSource; distance: number }

export type GoldenVerdict = {
  query: GoldenQuery
  /** `isSemanticMiss` over all candidates, with the cutoffs of `@carplates/shared`. */
  miss: boolean
  /** Document ids of the top `GOLDEN_TOP` hits (one per document, ranked by distance minus the source bonus). */
  top: string[]
  /** Best raw distance per source (absent = no candidate of that source). */
  best: Partial<Record<SemanticSource, number>>
  /** Raw distance of the nearest chunk of the expected document (a positive query only, absent when it was not a candidate). */
  expectedDistance?: number
  /** The source the expected document belongs to. */
  expectedSource?: SemanticSource
  ok: boolean
}

const matches = (docId: string, prefixes: readonly string[]): boolean => prefixes.some(p => docId.startsWith(p))

/** Same ranking as the API: one hit per document, nearest first by distance minus the source bonus. */
export function rankDocs(chunks: readonly GoldenChunk[]): string[] {
  const seen = new Set<string>()
  const docs: string[] = []
  const ranked = chunks.toSorted((a, b) => rankedDistance(a.source, a.distance) - rankedDistance(b.source, b.distance))
  for (const c of ranked) {
    if (seen.has(c.docId)) continue
    seen.add(c.docId)
    docs.push(c.docId)
  }
  return docs
}

export function judge(query: GoldenQuery, chunks: readonly GoldenChunk[]): GoldenVerdict {
  const miss = isSemanticMiss(chunks)
  const top = rankDocs(chunks).slice(0, GOLDEN_TOP)
  const best: GoldenVerdict['best'] = {}
  for (const source of SEMANTIC_SOURCES) {
    const distances = chunks.filter(c => c.source === source).map(c => c.distance)
    if (distances.length > 0) best[source] = Math.min(...distances)
  }
  if (query.expect === 'miss') return { query, miss, top, best, ok: miss }

  const wanted = query.expect
  const own = chunks.filter(c => matches(c.docId, wanted))
  const expectedDistance = own.length > 0 ? Math.min(...own.map(c => c.distance)) : undefined
  const expectedSource = own[0]?.source ?? sourceOfPrefix(wanted[0] ?? '')
  return {
    query,
    miss,
    top,
    best,
    expectedDistance,
    expectedSource,
    ok: !miss && top.some(docId => matches(docId, wanted))
  }
}

export type GoldenSummary = {
  total: number
  passed: number
  /** Failures not marked `known`. */
  failed: GoldenVerdict[]
  /** Failures that carry a `known` note. */
  known: GoldenVerdict[]
  /** Per source: the farthest raw distance a correct answer still had (the cutoff must be >= this). */
  positiveMax: Partial<Record<SemanticSource, number>>
  /** Per source: the nearest raw distance an off-topic query had (the cutoff must be < this). */
  negativeMin: Partial<Record<SemanticSource, number>>
}

export function summarize(verdicts: readonly GoldenVerdict[]): GoldenSummary {
  const positiveMax: GoldenSummary['positiveMax'] = {}
  const negativeMin: GoldenSummary['negativeMin'] = {}
  for (const v of verdicts) {
    if (v.query.expect === 'miss') {
      if (v.query.known) continue
      for (const source of SEMANTIC_SOURCES) {
        const d = v.best[source]
        if (d !== undefined) negativeMin[source] = Math.min(negativeMin[source] ?? Infinity, d)
      }
    } else if (v.expectedSource && v.expectedDistance !== undefined) {
      positiveMax[v.expectedSource] = Math.max(positiveMax[v.expectedSource] ?? -Infinity, v.expectedDistance)
    }
  }
  const bad = verdicts.filter(v => !v.ok)
  return {
    total: verdicts.length,
    passed: verdicts.length - bad.length,
    failed: bad.filter(v => !v.query.known),
    known: bad.filter(v => v.query.known),
    positiveMax,
    negativeMin
  }
}
