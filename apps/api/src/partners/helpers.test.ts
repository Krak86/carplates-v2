import { describe, expect, it } from 'vitest'

import {
  hashPartnerKey,
  isPartnerKeyShape,
  newPartnerKey,
  partnerKeyPrefix,
  secondsToNextUtcDay,
  utcDay
} from './helpers.js'

describe('partner key helpers', () => {
  it('makes a scheme-marked key of 256 random bits, different every time', () => {
    const key = newPartnerKey()
    expect(key).toMatch(/^cua_[\w-]{43}$/)
    expect(newPartnerKey()).not.toBe(key)
  })

  it('hashes to SHA-256 hex, which does not contain the key', () => {
    expect(hashPartnerKey('cua_abc')).toMatch(/^[0-9a-f]{64}$/)
    expect(hashPartnerKey('cua_abc')).toBe(hashPartnerKey('cua_abc'))
    expect(hashPartnerKey('cua_abc')).not.toContain('abc_')
  })

  it('accepts only the shape of a generated key', () => {
    const key = newPartnerKey()
    expect(isPartnerKeyShape(key)).toBe(true)
    for (const bad of [undefined, [key], '', 'cua_abc', `${key}x`, key.slice(0, -1), key.replace('cua_', 'abc_')]) {
      expect(isPartnerKeyShape(bad)).toBe(false)
    }
  })

  it('counts days in UTC and the seconds left in one', () => {
    const late = Date.parse('2026-12-29T23:59:30Z')
    expect(utcDay(late)).toBe('2026-12-29')
    expect(utcDay(late + 30_000)).toBe('2026-12-30')
    expect(secondsToNextUtcDay(late)).toBe(30)
    expect(secondsToNextUtcDay(late + 30_000)).toBe(86_400)
  })

  it('keeps only the scheme and eight characters as the prefix', () => {
    expect(partnerKeyPrefix('cua_1234567890abcdef')).toBe('cua_12345678')
  })
})
