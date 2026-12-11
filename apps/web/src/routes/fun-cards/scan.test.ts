import { describe, expect, it } from 'vitest'

import { addNoise, perspectiveFraction, scanQuad, seededRandom, warpStrips, type Matrix, type Point } from './scan'

const apply = (m: Matrix, x: number, y: number): Point => ({
  x: m[0] * x + m[2] * y + m[4],
  y: m[1] * x + m[3] * y + m[5]
})
const near = (a: Point, b: Point, tol = 1): void => {
  expect(Math.abs(a.x - b.x)).toBeLessThan(tol)
  expect(Math.abs(a.y - b.y)).toBeLessThan(tol)
}

describe('seededRandom', () => {
  it('is deterministic per seed, in [0, 1)', () => {
    const a = seededRandom(7)
    const b = seededRandom(7)
    const seq = Array.from({ length: 20 }, () => a())
    expect(seq).toEqual(Array.from({ length: 20 }, () => b()))
    expect(seq.every(n => n >= 0 && n < 1)).toBe(true)
    expect(seededRandom(8)()).not.toBe(seq[0])
  })
})

describe('scanQuad', () => {
  it('stays on the canvas with a shorter far edge', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const q = scanQuad(1600, 1120, 1011 / 638, seededRandom(seed))
      for (const p of [q.tl, q.tr, q.br, q.bl]) {
        expect(p.x).toBeGreaterThan(0)
        expect(p.x).toBeLessThan(1600)
        expect(p.y).toBeGreaterThan(0)
        expect(p.y).toBeLessThan(1120)
      }
      expect(Math.hypot(q.tr.x - q.tl.x, q.tr.y - q.tl.y)).toBeLessThan(Math.hypot(q.br.x - q.bl.x, q.br.y - q.bl.y))
    }
  })
})

describe('perspectiveFraction', () => {
  it('fixes both ends and gives the near rows more room when k > 1', () => {
    expect(perspectiveFraction(0, 1.2)).toBe(0)
    expect(perspectiveFraction(1, 1.2)).toBeCloseTo(1)
    expect(perspectiveFraction(0.5, 1.2)).toBeGreaterThan(0.5)
    expect(perspectiveFraction(0.5, 1)).toBeCloseTo(0.5)
  })
})

describe('warpStrips', () => {
  const quad = { tl: { x: 300, y: 200 }, tr: { x: 1200, y: 220 }, br: { x: 1300, y: 900 }, bl: { x: 220, y: 880 } }
  const strips = warpStrips(1000, 600, quad, 100)

  it('covers the whole source once, with a one-pixel overlap', () => {
    expect(strips).toHaveLength(100)
    expect(strips[0]?.sy).toBe(0)
    const last = strips[99]!
    expect(last.sy + last.sh).toBeCloseTo(600)
    expect(strips[1]!.sy).toBeCloseTo(6)
    expect(strips[0]!.sh).toBeCloseTo(7)
  })

  it('maps the top corners and the bottom edge onto the quad', () => {
    near(apply(strips[0]!.matrix, 0, 0), quad.tl)
    near(apply(strips[0]!.matrix, 1000, 0), quad.tr)
    near(apply(strips[99]!.matrix, 0, 600), quad.bl, 3)
    near(apply(strips[99]!.matrix, 1000, 600), quad.br, 8)
  })

  it('moves down the screen as it moves down the card', () => {
    const ys = strips.map(s => apply(s.matrix, 500, s.sy).y)
    expect(ys.every((y, i) => i === 0 || y > ys[i - 1]!)).toBe(true)
  })
})

describe('addNoise', () => {
  it('perturbs each pixel equally in all channels, within the amount, and keeps it opaque', () => {
    const data = new Uint8ClampedArray(4 * 400).fill(128)
    addNoise(data, 20, seededRandom(3))
    let changed = 0
    for (let i = 0; i < data.length; i += 4) {
      expect(data[i]).toBe(data[i + 1])
      expect(data[i]).toBe(data[i + 2])
      expect(data[i + 3]).toBe(255)
      expect(Math.abs(data[i]! - 128)).toBeLessThanOrEqual(20)
      if (data[i] !== 128) changed++
    }
    expect(changed).toBeGreaterThan(300)
  })
})
