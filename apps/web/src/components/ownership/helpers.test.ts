import { describe, expect, it } from 'vitest'

import { allAgesBand, bandHasData, bandKey, flipShare, holdingPeriod } from './helpers'

describe('holdingPeriod', () => {
  it('reads months under two years and years above', () => {
    expect(holdingPeriod(10)).toEqual({ unit: 'months', value: 1 })
    expect(holdingPeriod(365)).toEqual({ unit: 'months', value: 12 })
    expect(holdingPeriod(700)).toEqual({ unit: 'months', value: 23 })
    expect(holdingPeriod(1000)).toEqual({ unit: 'years', value: 2.7 })
  })
})

describe('band helpers', () => {
  const band = {
    band: 'all' as const,
    tenures: 400,
    medianDays: 900,
    p25Days: 300,
    p75Days: 1800,
    flip1y: 100,
    avgOwners: 2.5
  }
  it('gates on the minimum tenures', () => {
    expect(bandHasData(band)).toBe(true)
    expect(bandHasData({ tenures: 199 })).toBe(false)
  })
  it('computes the one-year share and finds the all-ages band', () => {
    expect(flipShare(band)).toBe(0.25)
    expect(flipShare({ tenures: 0, flip1y: 0 })).toBe(0)
    expect(allAgesBand([{ ...band, band: '0-3' }, band])).toBe(band)
    expect(allAgesBand(null)).toBeUndefined()
  })
  it('maps band ids to key suffixes', () => {
    expect(['all', '0-3', '4-7', '8-12', '13+'].map(b => bandKey(b as 'all'))).toEqual(['all', 'b0', 'b4', 'b8', 'b13'])
  })
})
