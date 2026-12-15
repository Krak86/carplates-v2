import { type ModelReferenceRow, type VdbMatch, matchVdbModelAcrossMakes } from './vdbMatch.js'

/** Traficom (Finland) vehicle-statistics rows: groups below this many cars are dropped by the ingest. */
export const FI_MIN_N = 3

/** Below this many cars a make/model/year/fuel group is a "small sample" (same threshold as RDW specs). */
export const FI_MIN_DISPLAY_N = 10

/** Odometer percentiles (p25/p50/p75) need at least this many readings, else they are not stored. */
export const FI_MIN_KM_N = 30

/** Odometer sanity window: km at the last inspection, 0 < km <= this. The register has readings up to 1.28 billion. */
export const FI_MAX_KM = 1_000_000

/** One distinct Traficom model (years and fuels collapsed) - what the matcher runs over. `aliases` is always empty. */
export type FiReferenceRow = ModelReferenceRow & { make: string; model: string }

/**
 * The one matcher for Traficom: the VehiclesDB rules (`matchVdbModelAcrossMakes`) over the Finnish trade names.
 * Only passenger cars (`kind` `car`) are ingested, so a registry car matches `car` rows only. Null on a miss: hide, never guess.
 */
export function matchFiModel<T extends FiReferenceRow>(
  rows: readonly T[],
  mk: string,
  model: string
): VdbMatch<T> | null {
  return matchVdbModelAcrossMakes(rows, mk, model, ['car'])
}

/** True when the figures come from too few cars to be representative. */
export const isSmallFiSample = (n: number): boolean => n < FI_MIN_DISPLAY_N
