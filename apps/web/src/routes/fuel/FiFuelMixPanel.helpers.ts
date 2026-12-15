import type { FiFleetYear } from '@carplates/shared'

/** Fuel classes of the Finnish register the mix panel switches between. */
export const FI_MIX_CLASSES = ['petrol', 'diesel', 'hev', 'phev', 'electric'] as const
export type FiMixClass = (typeof FI_MIX_CLASSES)[number]
export const DEFAULT_FI_MIX_CLASS: FiMixClass = 'electric'

/** How many of the newest first-use years the panel lists. */
export const FI_MIX_YEARS = 15

/** The newest years that have at least one car, oldest first. */
export const fiMixYears = (byYear: readonly FiFleetYear[]): FiFleetYear[] =>
  byYear.filter(y => y.n > 0).slice(-FI_MIX_YEARS)

/** Share (0-100) of the year's cars that run on this fuel class; 0 for an empty year. */
export const fiMixShare = (year: FiFleetYear, fuel: FiMixClass): number =>
  year.n > 0 ? (year[fuel] / year.n) * 100 : 0
