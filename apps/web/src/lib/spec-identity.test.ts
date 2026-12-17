import { describe, expect, it } from 'vitest'

import { specOf } from './spec-identity'

describe('specOf', () => {
  it('maps an upfitter code to its base car', () => {
    expect(specOf('СКС', 'HI30-ПС')).toEqual({ brand: 'HYUNDAI', model: 'I30' })
  })

  it('keeps an ordinary or unmapped pair as is', () => {
    expect(specOf('BMW', 'X5')).toEqual({ brand: 'BMW', model: 'X5' })
    expect(specOf('СКС', 'KIS-01')).toEqual({ brand: 'СКС', model: 'KIS-01' })
  })

  it('passes a missing brand or model through', () => {
    expect(specOf(null, 'X5')).toEqual({ brand: null, model: 'X5' })
    expect(specOf('BMW', undefined)).toEqual({ brand: 'BMW', model: null })
  })
})
