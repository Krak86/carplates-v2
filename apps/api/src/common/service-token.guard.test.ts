import { describe, expect, it } from 'vitest'

import { serviceTokenMatches } from './service-token.guard.js'

const TOKEN = 'a'.repeat(32)

describe('serviceTokenMatches', () => {
  it('accepts the exact token', () => {
    expect(serviceTokenMatches(TOKEN, TOKEN)).toBe(true)
  })

  it('rejects a wrong, shorter or missing token', () => {
    expect(serviceTokenMatches('b'.repeat(32), TOKEN)).toBe(false)
    expect(serviceTokenMatches('a'.repeat(31), TOKEN)).toBe(false)
    expect(serviceTokenMatches(undefined, TOKEN)).toBe(false)
    expect(serviceTokenMatches([TOKEN, TOKEN], TOKEN)).toBe(false)
  })

  it('rejects everything when the secret is not configured', () => {
    expect(serviceTokenMatches('', undefined)).toBe(false)
    expect(serviceTokenMatches(TOKEN, undefined)).toBe(false)
  })
})
