import { describe, expect, it } from 'vitest'

import { fiStatsResponseSchema } from './fi.js'
import { fuelEconomyWithRealResponseSchema } from './fuelReal.js'

describe('fuelEconomyWithRealResponseSchema', () => {
  it('accepts an answer cached before the real-world block existed', () => {
    const old = { make: 'SKODA', model: 'OCTAVIA', year: 2018, estimate: null }
    expect(fuelEconomyWithRealResponseSchema.parse(old).realWorld).toBeUndefined()
  })

  it('accepts a PHEV block without a gap', () => {
    const parsed = fuelEconomyWithRealResponseSchema.parse({
      make: 'BMW',
      model: '330E',
      year: 2022,
      estimate: null,
      realWorld: {
        scope: 'year',
        yearFrom: 2022,
        yearTo: 2022,
        fuelCategory: 'petrol',
        powertrain: 'phev',
        n: 120,
        small: false,
        rwL100P50: 4.9,
        rwKwh100P50: 18.2,
        officialL100P50: 1.6,
        gapPctP50: null,
        edsPctP50: 38
      }
    })
    expect(parsed.realWorld?.gapPctP50).toBeNull()
    expect(parsed.realWorld?.rwL100P25).toBeUndefined()
  })
})

describe('fiStatsResponseSchema', () => {
  it('accepts a miss and a payload with only the required fields', () => {
    expect(fiStatsResponseSchema.parse({ brand: 'LADA', model: '2107', year: 1990 }).match).toBeUndefined()
    expect(fiStatsResponseSchema.parse({ brand: 'LADA', model: '2107', year: 1990, match: null }).match).toBeNull()
    expect(
      fiStatsResponseSchema.parse({
        brand: 'TOYOTA',
        model: 'COROLLA',
        year: 2015,
        match: {
          makeName: 'Toyota',
          modelName: 'Corolla',
          how: 'exact',
          crossMake: false,
          fuel: 'petrol',
          year: 2015,
          exactYear: true,
          n: 900,
          small: false,
          sourceYear: 2026,
          sourceDate: '2026-09-30'
        }
      }).match?.byYear
    ).toBeUndefined()
  })
})
