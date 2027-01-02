import { describe, expect, it } from 'vitest'

import { indexRaionStats, logShade, parseMapLevel, raionKey } from '@/routes/stats/RaionMap.helpers'

describe('parseMapLevel', () => {
  it('falls back to oblasts', () => {
    expect(parseMapLevel('raions')).toBe('raions')
    expect(parseMapLevel(null)).toBe('oblasts')
    expect(parseMapLevel('hromadas')).toBe('oblasts')
  })
})

describe('logShade', () => {
  it('runs from 0 to 1 on a log scale', () => {
    expect(logShade(10, 10, 1000)).toBe(0)
    expect(logShade(100, 10, 1000)).toBeCloseTo(0.5)
    expect(logShade(1000, 10, 1000)).toBe(1)
  })

  it('does not divide by zero when every raion is equal', () => {
    expect(logShade(5, 5, 5)).toBe(1)
  })
})

describe('indexRaionStats', () => {
  it('keys a raion by oblast and name', () => {
    const entry = {
      oblast: 'Львівська',
      raion: 'Львівський',
      fleet: 1,
      models: [],
      fuels: [],
      hazards: 0,
      concentrations: 0,
      auctions: 0
    }
    expect(indexRaionStats([entry]).get(raionKey('Львівська', 'Львівський'))).toBe(entry)
  })
})
