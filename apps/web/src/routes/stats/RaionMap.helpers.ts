import type { RaionStats } from '@carplates/shared'

/** The map level of the region view, kept in `?level=`. */
export const MAP_LEVELS = ['oblasts', 'raions'] as const
export type MapLevel = (typeof MAP_LEVELS)[number]
export const DEFAULT_MAP_LEVEL: MapLevel = 'oblasts'

export function parseMapLevel(raw: string | null): MapLevel {
  return MAP_LEVELS.find(l => l === raw) ?? DEFAULT_MAP_LEVEL
}

export const raionKey = (oblast: string, raion: string): string => `${oblast}|${raion}`

export function indexRaionStats(raions: readonly RaionStats[]): Map<string, RaionStats> {
  return new Map(raions.map(r => [raionKey(r.oblast, r.raion), r]))
}

/**
 * Position of a fleet on the colour ramp, 0..1, on a log scale: Kyiv has hundreds of times the cars of the smallest raion,
 * so a linear ramp would paint everything else the same.
 */
export function logShade(value: number, min: number, max: number): number {
  if (value <= 0 || min <= 0 || max <= min) return 1
  return (Math.log(value) - Math.log(min)) / (Math.log(max) - Math.log(min))
}

export type RaionOption = { key: string; raion: string; label: string }

/** The raion the search text names: a whole suggestion ("raion, oblast"), or a raion name that only one raion has. */
export function findRaion(options: readonly RaionOption[], text: string): string | undefined {
  const query = text.trim().toLocaleLowerCase('uk')
  const byLabel = options.find(o => o.label.toLocaleLowerCase('uk') === query)
  if (byLabel) return byLabel.key
  const byName = options.filter(o => o.raion.toLocaleLowerCase('uk') === query)
  return byName.length === 1 ? byName[0]?.key : undefined
}
