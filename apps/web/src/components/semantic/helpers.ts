import { isShortSeriesPlate, isSovietPlate, isUaPlate, isVin } from '@carplates/shared'
import type { SemanticHit, SemanticLang } from '@carplates/shared'
import { SEMANTIC_LANGS, SEMANTIC_MIN_QUERY_LENGTH } from '@carplates/shared'

/** Home page URL param holding a free-text query (`/?q=brake recall Golf`). Plates / VINs stay path based (`/AA1234BB`). */
export const SEMANTIC_QUERY_PARAM = 'q'

export type HitKind = 'model' | 'recall' | 'help' | 'faults'

/** Most "Common faults" cards on the home results (one per mileage band when the query names none). */
export const MAX_FAULT_CARDS = 3

/**
 * True when the text should go to the semantic endpoint instead of the plate / VIN lookup: not a plate or VIN shape (the shared
 * checks decide, nothing is re-implemented), and it reads like words: a run of 3+ letters that is a phrase (has a space) or has
 * no digits at all. "AA 12" or "KRAK86" keep the plate path (a partial plate is a plate search), "Golf 7" and "brake recall" do not.
 */
export function isFreeTextQuery(input: string): boolean {
  const q = input.replace(/\s+/g, ' ').trim()
  if (q.length < SEMANTIC_MIN_QUERY_LENGTH) return false
  if (isUaPlate(q) || isSovietPlate(q) || isShortSeriesPlate(q) || isVin(q)) return false
  if (!/\p{L}{3,}/u.test(q)) return false
  return q.includes(' ') || !/\d/.test(q)
}

/** The site language as a corpus language: the UI language, because cross-language retrieval is not reliable. */
export function toSemanticLang(language: string): SemanticLang {
  return SEMANTIC_LANGS.find(l => l === language) ?? 'ua'
}

/** Card type from the hit: a recall doc, a catalog doc (model page) or a help text. */
export function hitKind(hit: Pick<SemanticHit, 'source'>): HitKind {
  if (hit.source === 'recall') return 'recall'
  if (hit.source === 'catalog') return 'model'
  if (hit.source === 'mot') return 'faults'
  return 'help'
}

/** Only in-app paths are links (the API returns routes, but the answer crossed a boundary). */
export function safeHitUrl(url: string | null): string | null {
  return url && url.startsWith('/') && !url.startsWith('//') ? url : null
}
