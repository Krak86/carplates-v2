import { describe, expect, it } from 'vitest'

import { hasSubject, toAlpha, toModelInput } from './photo-matte.helpers'

describe('toModelInput', () => {
  it('splits RGBA into RGB planes mapped to -1..1', () => {
    const input = toModelInput([0, 255, 0, 255, 255, 0, 255, 0], 2, 1)
    expect([...input]).toEqual([-1, 1, 1, -1, -1, 1])
  })
})

describe('toAlpha', () => {
  it('keeps the size it was given and interpolates between cells', () => {
    expect([...toAlpha([0, 1], 2, 1, 2, 1)]).toEqual([0, 255])
    expect([...toAlpha([0, 1], 2, 1, 4, 1)]).toEqual([0, 64, 191, 255])
  })
})

describe('hasSubject', () => {
  it('needs a real share of the crop', () => {
    expect(hasSubject([255, 0, 0, 0])).toBe(true)
    expect(hasSubject([100, 0, 0, 0])).toBe(false)
  })
})
