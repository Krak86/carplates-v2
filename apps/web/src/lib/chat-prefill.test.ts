import { describe, expect, it } from 'vitest'

import { sanitizeChatPrefill } from './chat-prefill'

describe('sanitizeChatPrefill', () => {
  it('returns an empty string for nothing', () => {
    expect(sanitizeChatPrefill(null)).toBe('')
    expect(sanitizeChatPrefill(undefined)).toBe('')
    expect(sanitizeChatPrefill('')).toBe('')
  })

  it('masks plates and VINs and trims', () => {
    const out = sanitizeChatPrefill('  why AA1234BB and WVWZZZ1KZAW123456  ')
    expect(out).not.toContain('AA1234BB')
    expect(out).not.toContain('WVWZZZ1KZAW123456')
    expect(out.startsWith('why')).toBe(true)
  })

  it('caps the length', () => {
    expect(sanitizeChatPrefill('x'.repeat(5000))).toHaveLength(1000)
  })
})
