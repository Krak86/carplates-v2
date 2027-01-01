import { describe, expect, it } from 'vitest'

import { formatRange } from './FuelSplitChip.helpers'

describe('formatRange', () => {
  it('collapses equal ends', () => {
    expect(formatRange(8, 8)).toBe('8.0')
    expect(formatRange(8.4, 9.8)).toBe('8.4–9.8')
  })
})
