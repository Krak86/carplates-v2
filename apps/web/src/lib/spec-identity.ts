import { specIdentity } from '@carplates/shared'

type Pair = { brand: string | null; model: string | null }

/**
 * Brand + model for model-level data (specs, photos, ratings, recalls, ...): the base car of a known upfitter code
 * (`СКС HI30-ПС` -> `HYUNDAI I30`), else the raw pair. Registry-keyed things keep the raw pair.
 * Null-safe wrapper of the shared `specIdentity`: a missing brand or model passes through unchanged.
 */
export function specOf(brand: string | null | undefined, model: string | null | undefined): Pair {
  return brand && model ? specIdentity(brand, model) : { brand: brand ?? null, model: model ?? null }
}
