import { describe, expect, it } from 'vitest'

import { formatDay, formatPer10k, formatRatio } from '@/components/theft/helpers'

describe('theft helpers', () => {
  it('formats the rate and the ratio', () => {
    expect(formatPer10k({ cases: 5, wanted: 0, fleet: 4000 }, 'en')).toBe('12.5')
    expect(formatPer10k({ cases: 5, wanted: 0, fleet: 0 }, 'en')).toBe('-')
    expect(formatRatio(2.44, 'en')).toBe('2.4')
    expect(formatRatio(12.6, 'en')).toBe('13')
  })

  it('formats a day and keeps an unparsable value', () => {
    expect(formatDay('2026-12-13', 'en')).toBe('December 13, 2026')
    expect(formatDay('nope', 'en')).toBe('nope')
  })
})
