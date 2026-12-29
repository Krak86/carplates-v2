import { describe, expect, it } from 'vitest'

import { hashPartnerKey, newPartnerKey, partnerKeyPrefix } from './helpers.js'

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

  it('keeps only the scheme and eight characters as the prefix', () => {
    expect(partnerKeyPrefix('cua_1234567890abcdef')).toBe('cua_12345678')
  })
})
