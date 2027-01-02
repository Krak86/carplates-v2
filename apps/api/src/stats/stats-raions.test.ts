import { describe, expect, it } from 'vitest'

import { foldRaionStats } from './stats-raions.js'

const row = (facet: string, oblast: string, raion: string, value: string, n: number) => ({
  facet,
  oblast,
  raion,
  value,
  n
})

const ROWS = [
  row('fleet', 'Львівська', 'Львівський', '', 500),
  row('model', 'Львівська', 'Львівський', 'VW GOLF', 40),
  row('fuel', 'Львівська', 'Львівський', 'petrol', 300),
  row('hazard', 'Львівська', 'Львівський', 'hazard', 3),
  row('hazard', 'Львівська', 'Львівський', 'concentration', 2),
  row('auction', 'Одеська', 'Одеський', '', 7),
  row('meta', '', '', 'unresolved', 11),
  row('meta', '', '', 'no-code', 22),
  row('meta', '', '', 'hazard-year', 2025)
]

describe('foldRaionStats', () => {
  it('groups the facets per raion and reads the meta rows', () => {
    const out = foldRaionStats(ROWS)
    expect(out).toMatchObject({ hazardYear: 2025, unresolved: 11, noCode: 22 })
    expect(out.raions[0]).toEqual({
      oblast: 'Львівська',
      raion: 'Львівський',
      fleet: 500,
      models: [{ value: 'VW GOLF', n: 40 }],
      fuels: [{ value: 'petrol', n: 300 }],
      hazards: 3,
      concentrations: 2,
      auctions: 0
    })
    expect(out.raions[1]).toMatchObject({ raion: 'Одеський', fleet: 0, auctions: 7 })
  })

  it('filters by oblast but keeps the country-wide meta', () => {
    const out = foldRaionStats(ROWS, 'Одеська')
    expect(out.raions.map(r => r.raion)).toEqual(['Одеський'])
    expect(out.unresolved).toBe(11)
  })

  it('answers an empty rollup with empty lists', () => {
    expect(foldRaionStats([])).toEqual({ hazardYear: null, unresolved: 0, noCode: 0, raions: [] })
  })
})
