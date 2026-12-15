import { describe, expect, it } from 'vitest'

import { fiFuelShares, ukFuelShares } from '@/routes/stats/FinlandFleetPanel.helpers'

describe('fiFuelShares', () => {
  it('folds hev + phev into hybrid and the rest into other', () => {
    const shares = fiFuelShares([
      { fuel: 'petrol', n: 50 },
      { fuel: 'hev', n: 10 },
      { fuel: 'phev', n: 10 },
      { fuel: 'gas', n: 2 },
      { fuel: 'hydrogen', n: 3 },
      { fuel: 'electric', n: 25 }
    ])
    expect(Object.fromEntries(shares.map(s => [s.key, s.share]))).toEqual({
      petrol: 0.5,
      diesel: 0,
      hybrid: 0.2,
      electric: 0.25,
      other: 0.05
    })
  })

  it('gives zeros for an empty fleet', () => {
    expect(fiFuelShares([]).every(s => s.share === 0)).toBe(true)
  })
})

describe('ukFuelShares', () => {
  it('maps the powertrain classes to the same groups', () => {
    const shares = ukFuelShares([
      { fuelClass: 'petrol', n: 60 },
      { fuelClass: 'diesel', n: 30 },
      { fuelClass: 'hybrid', n: 4 },
      { fuelClass: 'electric', n: 2 },
      { fuelClass: 'gas', n: 3 },
      { fuelClass: 'unknown', n: 1 }
    ])
    expect(shares).toEqual({ petrol: 0.6, diesel: 0.3, hybrid: 0.04, electric: 0.02, other: 0.04 })
  })
})
