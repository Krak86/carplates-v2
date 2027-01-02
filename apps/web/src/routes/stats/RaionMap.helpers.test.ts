import { describe, expect, it } from 'vitest'

import { findRaion, indexRaionStats, logShade, parseMapLevel, raionKey } from '@/routes/stats/RaionMap.helpers'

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

describe('findRaion', () => {
  const options = [
    { key: 'a', raion: 'Львівський', label: 'Львівський, Львівська область' },
    { key: 'b', raion: 'Новий', label: 'Новий, Одна область' },
    { key: 'c', raion: 'Новий', label: 'Новий, Друга область' }
  ]

  it('takes a suggestion or a unique name, and nothing partial or ambiguous', () => {
    expect(findRaion(options, ' новий, друга область ')).toBe('c')
    expect(findRaion(options, 'ЛЬВІВСЬКИЙ')).toBe('a')
    expect(findRaion(options, 'Новий')).toBeUndefined()
    expect(findRaion(options, 'Льві')).toBeUndefined()
    expect(findRaion(options, '')).toBeUndefined()
  })
})
