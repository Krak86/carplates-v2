import { describe, expect, it } from 'vitest'

import { buildFiOverview, fiOldShare } from './fiOverview.js'
import type { FiRow } from './fiOverview.js'

const row = (model: string, firstUseYear: number, n: number, fuel = 'petrol'): FiRow => ({
  makeKey: 'toyota',
  modelKey: model.toLowerCase(),
  make: 'Toyota',
  model,
  firstUseYear,
  fuel,
  n
})

/** Cars first used in each of the ages 5..24 of a 2026 source: `n` per year from the function. */
const aged = (n: (age: number) => number): { year: number; n: number }[] =>
  Array.from({ length: 20 }, (_, i) => ({ year: 2026 - (5 + i), n: n(5 + i) }))

describe('fiOldShare', () => {
  it('counts cars aged 15-24 against cars aged 5-24 for a model sold all along', () => {
    const years = [{ year: 2026, n: 9000 }, ...aged(age => (age >= 15 ? 100 : 200))] // age 0 is outside the window
    expect(fiOldShare(years, 2026, 100)).toEqual({ mature: 3000, old: 1000, share: 1 / 3 })
  })

  it('is null for a model that stopped selling long ago or started recently', () => {
    expect(
      fiOldShare(
        aged(age => (age >= 15 ? 500 : 0)),
        2026,
        100
      )
    ).toBeNull()
    expect(
      fiOldShare(
        aged(age => (age < 10 ? 500 : 0)),
        2026,
        100
      )
    ).toBeNull()
  })

  it('is null below the floor of mature cars', () => {
    expect(
      fiOldShare(
        aged(() => 100),
        2026,
        5000
      )
    ).toBeNull()
  })

  it('ignores cars older than the window', () => {
    const r = fiOldShare([...aged(() => 100), { year: 1990, n: 9999 }], 2026, 100)
    expect(r?.mature).toBe(2000)
  })
})

describe('buildFiOverview', () => {
  const rows: FiRow[] = [
    ...aged(age => (age >= 15 ? 150 : 100)).map(y => row('Corolla', y.year, y.n)),
    row('Corolla', 2025, 900, 'hev'),
    row('Yaris', 2020, 400),
    row('Leaf', 2026, 50, 'electric')
  ]
  const o = buildFiOverview(rows, '2026-09-30')

  it('buckets the fleet by age and splits first-use years by fuel', () => {
    expect(o.sourceYear).toBe(2026)
    expect(o.cars).toBe(2500 + 900 + 400 + 50)
    expect(o.ageBuckets.map(b => b.key)).toEqual(['new', 'y1to5', 'y6to10', 'y11to20', 'y21plus'])
    expect(o.ageBuckets.reduce((s, b) => s + b.n, 0)).toBe(o.cars)
    expect(o.ageBuckets[0]).toEqual({ key: 'new', n: 50 })
    expect(o.byYear.find(y => y.year === 2025)).toMatchObject({ n: 900, hev: 900, petrol: 0 })
    expect(o.fuels[0]?.fuel).toBe('petrol')
  })

  it('ranks only models that pass the ranking gates', () => {
    expect(o.longest).toHaveLength(1)
    expect(o.longest[0]).toMatchObject({ make: 'Toyota', model: 'Corolla', mature: 2500, old: 1500 })
    expect(o.rankedModels).toBe(1)
  })
})
