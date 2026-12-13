import { describe, expect, it } from 'vitest'

import { foldTheftModel, foldTheftRanking } from './wanted-theft.js'
import type { TheftRow } from './wanted-theft.js'

const row = (makeSlug: string, modelSlug: string, region: string, cases: number, fleet: number): TheftRow => ({
  makeSlug,
  modelSlug,
  region,
  cases,
  wanted: 1,
  fleet,
  asOf: '2026-12-01'
})
const names = new Map([
  ['a/x', { makeName: 'A', modelName: 'X' }],
  ['b/y', { makeName: 'B', modelName: 'Y' }],
  ['c/z', { makeName: 'C', modelName: 'Z' }]
])
const rows = [
  row('', '', '', 1000, 1_000_000),
  row('a', 'x', '', 50, 10_000), // 50 per 10k
  row('b', 'y', '', 30, 100_000), // 3 per 10k
  row('c', 'z', '', 4, 3000), // too few cases
  row('d', 'w', '', 99, 5000), // no catalog name
  row('a', 'x', 'Київ', 10, 2500),
  row('a', 'x', 'Львівська область', 2, 1000)
]

describe('foldTheftRanking', () => {
  it('lists gated, named models by rate', () => {
    const out = foldTheftRanking(rows, names)
    expect(out.byModel.map(m => m.make)).toEqual(['a', 'b'])
    expect(out.overall.cases).toBe(1000)
    expect(out.asOf).toBe('2026-12-01')
    expect(out.byRegionModel.map(m => m.region)).toEqual(['Київ'])
  })

  it('is empty without rows', () => {
    expect(foldTheftRanking([], names)).toEqual({
      asOf: null,
      overall: { cases: 0, wanted: 0, fleet: 0 },
      byModel: [],
      byRegionModel: []
    })
  })
})

describe('foldTheftModel', () => {
  it('returns the model, the average and its busiest regions', () => {
    const out = foldTheftModel(rows, { make: 'a', model: 'x' })
    expect(out.model).toEqual({ cases: 50, wanted: 1, fleet: 10_000 })
    expect(out.regions.map(r => r.region)).toEqual(['Київ', 'Львівська область'])
  })

  it('has no model cell for a model without a case', () => {
    expect(foldTheftModel(rows, { make: 'x', model: 'q' }).model).toBeNull()
  })
})
