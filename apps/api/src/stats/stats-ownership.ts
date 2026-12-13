import { OWNERSHIP_MIN_TENURES, OWNERSHIP_ALL_BANDS } from '@carplates/shared'
import type { OwnershipBand, OwnershipResponse } from '@carplates/shared'

type Row = {
  makeSlug: string
  modelSlug: string
  ageBand: string
  tenures: number
  medianDays: number
  p25Days: number
  p75Days: number
  flip1y: number
  avgOwners: number
  asOf: string
}

/** Models listed in the /stats ranking. */
export const OWNERSHIP_TOP_MODELS = 40

const BAND_ORDER: readonly string[] = [OWNERSHIP_ALL_BANDS, '0-3', '4-7', '8-12', '13+']
const toBand = (r: Row): OwnershipBand => ({
  band: r.ageBand as OwnershipBand['band'],
  tenures: r.tenures,
  medianDays: r.medianDays,
  p25Days: r.p25Days,
  p75Days: r.p75Days,
  flip1y: r.flip1y,
  avgOwners: r.avgOwners
})
const byBand = (a: OwnershipBand, b: OwnershipBand): number => BAND_ORDER.indexOf(a.band) - BAND_ORDER.indexOf(b.band)

/**
 * Shapes the `stats_ownership` rows: the all-models bands, the asked model's bands (when `slugs` is given) or else the
 * models with the most tenures (only those that reach `OWNERSHIP_MIN_TENURES`, so the ranking never lists a thin one, and only
 * models with a catalog name).
 */
export function foldOwnership(
  rows: readonly Row[],
  slugs: { make: string; model: string } | null,
  names: ReadonlyMap<string, { makeName: string; modelName: string }> = new Map()
): OwnershipResponse {
  const known = rows.filter(r => BAND_ORDER.includes(r.ageBand))
  const overall = known
    .filter(r => r.makeSlug === '' && r.modelSlug === '')
    .map(toBand)
    .sort(byBand)
  const model = slugs
    ? known
        .filter(r => r.makeSlug === slugs.make && r.modelSlug === slugs.model)
        .map(toBand)
        .sort(byBand)
    : []
  const top = slugs
    ? []
    : known
        .filter(r => r.makeSlug !== '' && r.ageBand === OWNERSHIP_ALL_BANDS && r.tenures >= OWNERSHIP_MIN_TENURES)
        .sort((a, b) => b.tenures - a.tenures)
        .slice(0, OWNERSHIP_TOP_MODELS)
        .flatMap(r => {
          const name = names.get(`${r.makeSlug}/${r.modelSlug}`)
          return name ? [{ make: r.makeSlug, model: r.modelSlug, ...name, band: toBand(r) }] : []
        })
  const asOf = known.map(r => r.asOf).sort()[known.length - 1] ?? null
  return { asOf, overall, model: slugs && model.length > 0 ? model : null, top }
}
