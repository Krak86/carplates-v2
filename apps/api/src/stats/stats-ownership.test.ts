import { describe, expect, it } from 'vitest'

import { foldOwnership } from './stats-ownership.js'

const row = (makeSlug: string, modelSlug: string, ageBand: string, tenures: number, asOf = '2026-12-01') => ({
  makeSlug,
  modelSlug,
  ageBand,
  tenures,
  medianDays: 700,
  p25Days: 300,
  p75Days: 1500,
  flip1y: 10,
  avgOwners: 2.4,
  asOf
})

const rows = [
  row('', '', '4-7', 5000),
  row('', '', 'all', 9000),
  row('toyota', 'camry', 'all', 900),
  row('toyota', 'camry', '0-3', 300),
  row('vaz', 'lada2107', 'all', 120),
  row('bmw', '3series', 'all', 1500, '2026-12-10')
]

const names = new Map([
  ['toyota/camry', { makeName: 'Toyota', modelName: 'Camry' }],
  ['bmw/3series', { makeName: 'BMW', modelName: '3 Series' }]
])

describe('foldOwnership', () => {
  it('lists the overall bands in order and the busiest models above the minimum', () => {
    const out = foldOwnership(rows, null, names)
    expect(out.overall.map(b => b.band)).toEqual(['all', '4-7'])
    expect(out.top.map(t => `${t.make}/${t.model}`)).toEqual(['bmw/3series', 'toyota/camry'])
    expect(out.top[0]).toMatchObject({ makeName: 'BMW', modelName: '3 Series' })
    expect(out.model).toBeNull()
    expect(out.asOf).toBe('2026-12-10')
  })

  it('returns one model and no ranking', () => {
    const out = foldOwnership(rows, { make: 'toyota', model: 'camry' })
    expect(out.model?.map(b => b.band)).toEqual(['all', '0-3'])
    expect(out.top).toEqual([])
  })

  it('is null for a model without rows and handles an empty table', () => {
    expect(foldOwnership(rows, { make: 'a', model: 'b' }).model).toBeNull()
    expect(foldOwnership([], null)).toEqual({ asOf: null, overall: [], model: null, top: [] })
  })
})
