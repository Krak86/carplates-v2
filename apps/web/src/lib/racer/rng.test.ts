import { describe, expect, it } from 'vitest'
import { createRng } from './rng'

describe('createRng', () => {
  it('gives the same sequence for the same seed', () => {
    const a = createRng(12345)
    const b = createRng(12345)
    expect(Array.from({ length: 50 }, a)).toEqual(Array.from({ length: 50 }, b))
  })

  it('differs between seeds and stays in [0, 1)', () => {
    const a = Array.from({ length: 20 }, createRng(1))
    const b = Array.from({ length: 20 }, createRng(2))
    expect(a).not.toEqual(b)
    for (const v of [...a, ...b]) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})
