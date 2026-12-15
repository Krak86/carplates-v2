import { describe, expect, it } from 'vitest'

import {
  FUEL_REAL_SMALL_N,
  isPlausibleFuelRealGap,
  isSmallFuelRealSample,
  selectFuelRealWorld
} from './fuelRealMatch.js'
import type { FuelRealRow } from './fuelRealMatch.js'

const row = (over: Partial<FuelRealRow> = {}): FuelRealRow => ({
  modelKey: 'puma',
  modelYear: 2022,
  fuelCategory: 'petrol',
  powertrain: 'ice',
  n: 100,
  rwL100P25: 6,
  rwL100P50: 6.5,
  rwL100P75: 7,
  rwKwh100P50: null,
  rwCo2P50: 150,
  officialL100P50: 5.5,
  officialCo2P50: 125,
  gapPctP25: 10,
  gapPctP50: 18,
  gapPctP75: 28,
  edsPctP50: null,
  ccMedian: 999,
  ...over
})

describe('thresholds', () => {
  it('marks a sample below 30 as small', () => {
    expect(isSmallFuelRealSample(FUEL_REAL_SMALL_N - 1)).toBe(true)
    expect(isSmallFuelRealSample(FUEL_REAL_SMALL_N)).toBe(false)
  })
  it('accepts gaps in -30..+150 % only', () => {
    expect(isPlausibleFuelRealGap(20)).toBe(true)
    expect(isPlausibleFuelRealGap(-30)).toBe(true)
    expect(isPlausibleFuelRealGap(150)).toBe(true)
    expect(isPlausibleFuelRealGap(-31)).toBe(false)
    expect(isPlausibleFuelRealGap(151)).toBe(false)
    expect(isPlausibleFuelRealGap(Number.NaN)).toBe(false)
  })
})

describe('selectFuelRealWorld', () => {
  it('returns the own-year figure for a car inside the 2021-2023 window', () => {
    const e = selectFuelRealWorld([row({ modelYear: 2021 }), row({ modelYear: 2022, rwL100P50: 6.9 })], 'puma', {
      year: 2022,
      fuel: 'БЕНЗИН'
    })
    expect(e).toMatchObject({ scope: 'year', yearFrom: 2022, yearTo: 2022, rwL100P50: 6.9, small: false })
  })

  it('uses a year within the 3-year window, preferring the closest', () => {
    const e = selectFuelRealWorld([row({ modelYear: 2021 }), row({ modelYear: 2023, rwL100P50: 7 })], 'puma', {
      year: 2019,
      fuel: 'БЕНЗИН'
    })
    expect(e).toMatchObject({ scope: 'year', yearFrom: 2021 })
  })

  it('rolls up every year of the model for an older car', () => {
    const e = selectFuelRealWorld(
      [row({ modelYear: 2021, n: 100, rwL100P50: 6 }), row({ modelYear: 2023, n: 300, rwL100P50: 7 })],
      'puma',
      { year: 2012, fuel: 'БЕНЗИН' }
    )
    expect(e).toMatchObject({ scope: 'model', yearFrom: 2021, yearTo: 2023, n: 400 })
    expect(e!.rwL100P50).toBe(6.75) // n-weighted
  })

  it('matches the registry model as a prefix of the reference model (trim noise)', () => {
    const e = selectFuelRealWorld([row({ modelKey: 'glc300de4matic' })], 'glc300', { year: 2022, fuel: 'ДИЗЕЛЬНЕ' })
    expect(e).not.toBeNull()
  })

  it('misses on another model', () => {
    expect(selectFuelRealWorld([row()], 'fiesta', { year: 2022 })).toBeNull()
    expect(selectFuelRealWorld([], 'puma', { year: 2022 })).toBeNull()
  })

  it('never matches a pure electric car', () => {
    expect(selectFuelRealWorld([row()], 'puma', { year: 2022, fuel: 'ЕЛЕКТРО' })).toBeNull()
  })

  it('wants a hybrid or plug-in for "ЕЛЕКТРО АБО БЕНЗИН" and an ice car for plain petrol', () => {
    const rows = [row({ powertrain: 'ice', n: 500 }), row({ powertrain: 'hev', n: 50, rwL100P50: 5 })]
    expect(selectFuelRealWorld(rows, 'puma', { year: 2022, fuel: 'ЕЛЕКТРО АБО БЕНЗИН' })!.powertrain).toBe('hev')
    expect(selectFuelRealWorld(rows, 'puma', { year: 2022, fuel: 'БЕНЗИН' })!.powertrain).toBe('ice')
  })

  it('relaxes the fuel and powertrain when the model has no row of that kind', () => {
    const e = selectFuelRealWorld([row({ fuelCategory: 'diesel' })], 'puma', { year: 2022, fuel: 'БЕНЗИН' })
    expect(e!.fuelCategory).toBe('diesel')
  })

  it('prefers the engine within 12 % of the registered capacity', () => {
    const rows = [row({ ccMedian: 999, n: 100, rwL100P50: 6 }), row({ ccMedian: 1498, n: 400, rwL100P50: 8 })]
    expect(selectFuelRealWorld(rows, 'puma', { year: 2022, capacity: 1500 })!.rwL100P50).toBe(8)
    expect(selectFuelRealWorld(rows, 'puma', { year: 2022, capacity: 1000 })!.rwL100P50).toBe(6)
  })

  it('picks the biggest powertrain/fuel combination, never mixing two', () => {
    const rows = [row({ n: 100 }), row({ fuelCategory: 'diesel', n: 300, rwL100P50: 5.2 })]
    const e = selectFuelRealWorld(rows, 'puma', { year: 2022 })
    expect(e).toMatchObject({ fuelCategory: 'diesel', n: 300, rwL100P50: 5.2 })
  })

  it('flags a small sample and keeps null measures null', () => {
    const e = selectFuelRealWorld([row({ n: 12, edsPctP50: null, rwKwh100P50: null })], 'puma', { year: 2022 })
    expect(e).toMatchObject({ small: true, n: 12, edsPctP50: null, rwKwh100P50: null })
  })

  it('carries the PHEV electric share and kWh', () => {
    const e = selectFuelRealWorld([row({ powertrain: 'phev', edsPctP50: 38, rwKwh100P50: 17.4 })], 'puma', {
      year: 2022,
      fuel: 'ЕЛЕКТРО АБО БЕНЗИН'
    })
    expect(e).toMatchObject({ powertrain: 'phev', edsPctP50: 38, rwKwh100P50: 17.4 })
  })
})
