import { describe, expect, it } from 'vitest'

import { baseName } from './preview.service.js'

describe('baseName', () => {
  it('names the base car of an upfitter code in registry model spelling', () => {
    expect(baseName('СКС', 'HI30-ПС')).toBe('Hyundai I30')
    expect(baseName('СКС', 'TPR-ПС')).toBe('Toyota LAND CRUISER PRADO')
    expect(baseName('АП', 'РДСАП')).toBe('Renault DUSTER')
  })

  it('is null for an ordinary car, an unmapped code or missing input', () => {
    expect(baseName('HYUNDAI', 'I30')).toBeNull()
    expect(baseName('СКС', 'ZZZ-ПС')).toBeNull()
    expect(baseName(null, null)).toBeNull()
    expect(baseName(undefined, 'HI30-ПС')).toBeNull()
  })
})
