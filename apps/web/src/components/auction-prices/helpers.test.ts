import { describe, expect, it } from 'vitest'

import { allPriceBand, formatUah, priceBandHasData } from '@/components/auction-prices/helpers'

describe('auction price helpers', () => {
  it('gates a band on the minimum sample', () => {
    expect(priceBandHasData({ lots: 4 })).toBe(false)
    expect(priceBandHasData({ lots: 5 })).toBe(true)
  })

  it('finds the all-ages band', () => {
    const bands = [
      { band: '0-3', lots: 5, median: 1, p25: 1, p75: 1 },
      { band: 'all', lots: 9, median: 2, p25: 1, p75: 3 }
    ] as const
    expect(allPriceBand(bands)?.lots).toBe(9)
    expect(allPriceBand(null)).toBeUndefined()
  })

  it('formats hryvnias without decimals', () => {
    expect(formatUah(123000, 'en-US')).toMatch(/123,000/)
  })
})
