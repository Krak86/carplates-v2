import { describe, expect, it } from 'vitest'

import { knownFlags } from './vin-flags.js'

describe('knownFlags', () => {
  it('keeps known flags and drops unknown ones', () => {
    expect(knownFlags(['wmi_brand', 'future_flag'])).toEqual(['wmi_brand'])
  })

  it('gives null for none', () => {
    expect(knownFlags([])).toBeNull()
    expect(knownFlags(null)).toBeNull()
    expect(knownFlags(['future_flag'])).toBeNull()
  })
})
