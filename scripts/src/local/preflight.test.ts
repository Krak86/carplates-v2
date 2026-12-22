import { describe, expect, it } from 'vitest'

import { bytesToGb, parseMajor } from './preflight.js'

describe('preflight helpers', () => {
  it('reads the major of a version string', () => {
    expect(parseMajor('24.1.0')).toBe(24)
    expect(parseMajor('v24.11.1')).toBe(24)
    expect(parseMajor('12.3.4')).toBe(12)
    expect(parseMajor('pnpm 9.0.0')).toBe(9)
    expect(parseMajor('')).toBeNull()
    expect(parseMajor('latest')).toBeNull()
  })

  it('converts bytes to GB', () => {
    expect(bytesToGb(8 * 1024 ** 3)).toBe(8)
  })
})
