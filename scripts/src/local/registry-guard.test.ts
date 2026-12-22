import { describe, expect, it } from 'vitest'

import { classifyRegistry, SYNTHETIC_MAX_ROWS } from './registry-guard.js'

describe('classifyRegistry', () => {
  it('is empty at zero rows', () => {
    expect(classifyRegistry(0, 0)).toBe('empty')
  })

  it('calls the small demo seed synthetic', () => {
    expect(classifyRegistry(1000, 0)).toBe('synthetic')
    expect(classifyRegistry(SYNTHETIC_MAX_ROWS, 0)).toBe('synthetic')
  })

  it('never calls a table real-looking once it is bigger than the demo seed', () => {
    expect(classifyRegistry(SYNTHETIC_MAX_ROWS + 1, 0)).toBe('real')
    expect(classifyRegistry(24_700_000, 40)).toBe('real')
  })

  it('treats any ingested resource as real, even for a tiny table (a `--limit` slice)', () => {
    expect(classifyRegistry(100, 1)).toBe('real')
  })
})
