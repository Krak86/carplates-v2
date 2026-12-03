import { describe, expect, it } from 'vitest'

import { pickNeighbor } from '@/lib/roving-regions'

const grid = [
  { key: 'a', x: 0, y: 0 },
  { key: 'b', x: 10, y: 0 },
  { key: 'c', x: 0, y: 10 },
  { key: 'd', x: 10, y: 12 },
  { key: 'far', x: 100, y: 0 }
]

describe('pickNeighbor', () => {
  it('moves to the nearest shape in the direction', () => {
    expect(pickNeighbor(grid, 'a', 'right')).toBe('b')
    expect(pickNeighbor(grid, 'a', 'down')).toBe('c')
    expect(pickNeighbor(grid, 'd', 'left')).toBe('c')
    expect(pickNeighbor(grid, 'd', 'up')).toBe('b')
  })

  it('stays put at the edge and for unknown keys', () => {
    expect(pickNeighbor(grid, 'a', 'left')).toBeNull()
    expect(pickNeighbor(grid, 'far', 'right')).toBeNull()
    expect(pickNeighbor(grid, 'nope', 'right')).toBeNull()
  })
})
