import { describe, expect, it } from 'vitest'

import { findContentGaps, normalizeBrandSlug } from '@/lib/content-gaps'
import type { Make } from '@/lib/makes'

const make = (id: string, cars: number): Make => ({ id, name: id.toUpperCase(), cars, modelCount: 1 })

describe('findContentGaps', () => {
  const makes = [make('vw', 50), make('bmw', 300), make('audi', 100)]

  it('lists the makes without a story, biggest first, with their rank among all makes', () => {
    const { gaps, covered, total } = findContentGaps(makes, ['audi'])
    expect(gaps.map(g => [g.rank, g.make.id])).toEqual([
      [1, 'bmw'],
      [3, 'vw']
    ])
    expect(covered).toBe(1)
    expect(total).toBe(3)
  })

  it('matches a slug ignoring case and surrounding spaces, and ignores slugs of unknown makes', () => {
    const { gaps } = findContentGaps(makes, [' BMW ', 'lada'])
    expect(gaps.map(g => g.make.id)).toEqual(['audi', 'vw'])
  })

  it('is empty when every make is covered, and everything is a gap with no stories', () => {
    expect(findContentGaps(makes, ['vw', 'bmw', 'audi']).gaps).toEqual([])
    expect(findContentGaps(makes, []).gaps).toHaveLength(3)
    expect(findContentGaps([], ['bmw'])).toEqual({ gaps: [], covered: 0, total: 0 })
  })

  it('does not reorder the input', () => {
    findContentGaps(makes, [])
    expect(makes.map(m => m.id)).toEqual(['vw', 'bmw', 'audi'])
  })
})

describe('normalizeBrandSlug', () => {
  it('trims and lowercases', () => {
    expect(normalizeBrandSlug(' Land-Rover ')).toBe('land-rover')
  })
})
