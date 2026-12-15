import { describe, expect, it } from 'vitest'

import { fiMixShare, fiMixYears } from '@/routes/fuel/FiFuelMixPanel.helpers'

const year = (y: number, n: number, electric = 0) => ({
  year: y,
  n,
  petrol: n - electric,
  diesel: 0,
  hev: 0,
  phev: 0,
  electric,
  other: 0
})

describe('fiMixYears', () => {
  it('keeps the newest years with cars, oldest first', () => {
    const all = Array.from({ length: 20 }, (_, i) => year(2007 + i, i === 3 ? 0 : 100))
    const years = fiMixYears(all)
    expect(years).toHaveLength(15)
    expect(years.at(-1)?.year).toBe(2026)
    expect(years.every(y => y.n > 0)).toBe(true)
  })
})

describe('fiMixShare', () => {
  it('is the class share of the year in per cent', () => {
    expect(fiMixShare(year(2025, 200, 50), 'electric')).toBe(25)
    expect(fiMixShare(year(2025, 200, 50), 'petrol')).toBe(75)
  })
  it('is 0 for an empty year', () => {
    expect(fiMixShare(year(2025, 0), 'electric')).toBe(0)
  })
})
