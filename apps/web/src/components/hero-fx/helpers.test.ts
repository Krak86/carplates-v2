import { describe, expect, it } from 'vitest'

import {
  GYRO_RANGE_DEG,
  coverUv,
  createLru,
  depthAnchor,
  easeFactor,
  easeToward,
  fitWithin,
  glareTint,
  orientationToPose,
  pointerToUnit,
  swayPose
} from './helpers'

const rect = { left: 100, top: 50, width: 200, height: 100 }

describe('pointerToUnit', () => {
  it('maps the box centre to 0 and the corners to the edges', () => {
    expect(pointerToUnit(200, 100, rect)).toEqual({ x: 0, y: 0 })
    expect(pointerToUnit(100, 50, rect)).toEqual({ x: -1, y: -1 })
    expect(pointerToUnit(300, 150, rect)).toEqual({ x: 1, y: 1 })
  })

  it('keeps tracking a little outside the box, clamped to the edge, then lets go', () => {
    expect(pointerToUnit(320, 100, rect)).toEqual({ x: 1, y: 0 })
    expect(pointerToUnit(400, 100, rect)).toBeNull()
    expect(pointerToUnit(200, 0, rect)).toBeNull()
  })

  it('ignores an empty box', () => {
    expect(pointerToUnit(1, 1, { left: 0, top: 0, width: 0, height: 0 })).toBeNull()
  })
})

describe('easing', () => {
  it('moves a fraction of the way and is frame-rate independent', () => {
    expect(easeToward(0, 10, 0.1)).toBeCloseTo(1)
    expect(easeFactor(1000 / 60)).toBeCloseTo(0.12)
    const twoFrames = 1 - (1 - easeFactor(1000 / 120)) ** 2
    expect(twoFrames).toBeCloseTo(easeFactor(1000 / 60), 5)
  })

  it('caps a long gap (a tab that was in the background) so the pose does not jump', () => {
    expect(easeFactor(60_000)).toBe(easeFactor(100))
  })
})

describe('orientationToPose', () => {
  const base = { beta: 40, gamma: 0 }

  it('is relative to the first reading', () => {
    expect(orientationToPose(40, 0, 0, base)).toEqual({ x: 0, y: 0 })
    expect(orientationToPose(40, GYRO_RANGE_DEG / 2, 0, base).x).toBeCloseTo(0.5)
    expect(orientationToPose(40 + GYRO_RANGE_DEG, 0, 0, base).y).toBeCloseTo(1)
  })

  it('clamps and follows the screen rotation', () => {
    expect(orientationToPose(40, 90, 0, base).x).toBe(1)
    // landscape: the phone's front-back tilt moves the photo sideways
    expect(orientationToPose(40 + GYRO_RANGE_DEG, 0, 90, base)).toEqual({ x: 1, y: -0 })
    expect(orientationToPose(40 + GYRO_RANGE_DEG, 0, 270, base).x).toBe(-1)
  })
})

describe('swayPose', () => {
  it('stays well inside the real range and moves over time', () => {
    for (let t = 0; t < 30_000; t += 700) {
      const { x, y } = swayPose(t)
      expect(Math.abs(x)).toBeLessThanOrEqual(0.45)
      expect(Math.abs(y)).toBeLessThanOrEqual(0.25)
    }
    expect(swayPose(0)).not.toEqual(swayPose(2000))
  })
})

describe('coverUv', () => {
  it('shows the whole image when the box has its aspect', () => {
    expect(coverUv(200, 100, 400, 200)).toEqual({ scale: [1, 1], offset: [0, 0] })
  })

  it('crops the sides of a wide image in a square box, and the top and bottom of a tall one in a wide box', () => {
    const wide = coverUv(200, 100, 100, 100)
    expect(wide.scale[0]).toBeCloseTo(0.5)
    expect(wide.offset[0]).toBeCloseTo(0.25)
    const tall = coverUv(100, 200, 100, 50)
    expect(tall.scale[1]).toBeCloseTo(0.25)
    expect(tall.offset[1]).toBeCloseTo(0.375)
  })
})

describe('depthAnchor and fitWithin', () => {
  it('averages the map into 0-1', () => {
    expect(depthAnchor(new Uint8ClampedArray([0, 255]))).toBeCloseTo(0.5)
    expect(depthAnchor(new Uint8ClampedArray(0))).toBe(0.5)
  })

  it('scales a photo down to the longest side, never up', () => {
    expect(fitWithin(1036, 518, 518)).toEqual({ w: 518, h: 259 })
    expect(fitWithin(300, 200, 518)).toEqual({ w: 300, h: 200 })
  })
})

describe('glareTint', () => {
  it('lightens the paint toward white and falls back to warm white', () => {
    const [r, g, b] = glareTint('#000000')
    expect(r).toBeCloseTo(0.55)
    expect(g).toBeCloseTo(0.55)
    expect(b).toBeCloseTo(0.55)
    expect(glareTint('#ffffff')).toEqual([1, 1, 1])
    expect(glareTint(null)).toEqual([1, 0.97, 0.9])
    expect(glareTint('not a colour')).toEqual([1, 0.97, 0.9])
  })
})

describe('createLru', () => {
  it('drops the least recently used entry', () => {
    const lru = createLru<number>(2)
    lru.set('a', 1)
    lru.set('b', 2)
    expect(lru.get('a')).toBe(1) // a is now the freshest
    lru.set('c', 3)
    expect(lru.get('b')).toBeUndefined()
    expect(lru.get('a')).toBe(1)
    expect(lru.get('c')).toBe(3)
  })
})
