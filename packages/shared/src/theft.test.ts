import { describe, expect, it } from 'vitest'

import { theftChipApplies, theftHasEnoughData, theftPer10k, theftRatio } from './theft.js'

const overall = { cases: 1000, wanted: 100, fleet: 1_000_000 } // 10 per 10k

describe('theft helpers', () => {
  it('computes cases per 10k cars', () => {
    expect(theftPer10k({ cases: 50, wanted: 5, fleet: 100_000 })).toBeCloseTo(5)
    expect(theftPer10k({ cases: 1, wanted: 0, fleet: 0 })).toBeNull()
  })

  it('gates on fleet and cases', () => {
    expect(theftHasEnoughData({ cases: 5, wanted: 0, fleet: 2000 })).toBe(true)
    expect(theftHasEnoughData({ cases: 4, wanted: 0, fleet: 2000 })).toBe(false)
    expect(theftHasEnoughData({ cases: 50, wanted: 0, fleet: 1999 })).toBe(false)
    expect(theftHasEnoughData(null)).toBe(false)
  })

  it('gives the ratio to the average only for a model with enough data', () => {
    expect(theftRatio({ cases: 50, wanted: 0, fleet: 10_000 }, overall)).toBeCloseTo(5)
    expect(theftRatio({ cases: 2, wanted: 0, fleet: 100 }, overall)).toBeNull()
    expect(theftRatio({ cases: 50, wanted: 0, fleet: 10_000 }, { cases: 0, wanted: 0, fleet: 1000 })).toBeNull()
  })

  it('shows the chip from twice the average', () => {
    expect(theftChipApplies({ cases: 20, wanted: 0, fleet: 10_000 }, overall)).toBe(true) // 20 per 10k = 2x
    expect(theftChipApplies({ cases: 19, wanted: 0, fleet: 10_000 }, overall)).toBe(false)
    expect(theftChipApplies(null, overall)).toBe(false)
  })
})
