import { describe, expect, it } from 'vitest'

import { foldAuctionPrices, quantile } from './auction-prices.js'
import type { SoldLot } from './auction-prices.js'

const lot = (
  price: number,
  year: number,
  soldYear: number,
  slugs: [string, string] | null = ['toyota', 'camry']
): SoldLot => ({
  source: 'setam',
  make_slug: slugs?.[0] ?? null,
  model_slug: slugs?.[1] ?? null,
  year,
  sold_year: soldYear,
  sale_price: price,
  sold_at: `${soldYear}-06-30T00:00:00.000Z`
})

const names = new Map([['toyota/camry', { makeName: 'Toyota', modelName: 'Camry' }]])

describe('quantile', () => {
  it('interpolates like percentile_cont', () => {
    expect(quantile([10, 20, 30, 40], 0.5)).toBe(25)
    expect(quantile([10, 20, 30, 40], 0.25)).toBe(17.5)
    expect(quantile([], 0.5)).toBe(0)
  })
})

describe('foldAuctionPrices', () => {
  const lots = [
    ...[100, 200, 300, 400, 500].map(p => lot(p, 2022, 2024)),
    ...[50, 60].map(p => lot(p, 2010, 2024)),
    lot(999, 2015, 2024, null)
  ]

  it('splits the overall rows into the shared age bands and counts unresolved lots', () => {
    const r = foldAuctionPrices(lots, null, null, names)
    expect(r.overall.map(b => [b.band, b.lots])).toEqual([
      ['all', 8],
      ['0-3', 5],
      ['8-12', 1],
      ['13+', 2]
    ])
    expect(r.asOf).toBe('2024-06-30')
    expect(r.model).toBeNull()
  })

  it('ranks only models that reach the minimum sample and have a catalog name', () => {
    const r = foldAuctionPrices(lots, null, 'setam', names)
    expect(r.source).toBe('setam')
    expect(r.top).toHaveLength(1)
    expect(r.top[0]).toMatchObject({ make: 'toyota', model: 'camry', makeName: 'Toyota' })
    expect(r.top[0]?.band).toMatchObject({ band: 'all', lots: 7, median: 200 })
  })

  it('returns the bands of one model, null when it has no lots', () => {
    expect(foldAuctionPrices(lots, { make: 'toyota', model: 'camry' }, null).model?.[0]).toMatchObject({
      band: 'all',
      lots: 7
    })
    expect(foldAuctionPrices(lots, { make: 'kia', model: 'rio' }, null).model).toBeNull()
    expect(foldAuctionPrices(lots, { make: 'toyota', model: 'camry' }, null).top).toEqual([])
  })

  it('handles no lots', () => {
    expect(foldAuctionPrices([], null, null)).toEqual({ asOf: null, source: null, overall: [], model: null, top: [] })
  })
})
