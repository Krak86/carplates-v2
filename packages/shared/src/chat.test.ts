import { describe, expect, it } from 'vitest'

import { CHAT_BLOCKED_COUNTRIES, chatEventSchema, chatRequestSchema, isChatRegionBlocked } from './chat.js'

describe('isChatRegionBlocked', () => {
  it('blocks EU, EEA, UK and Switzerland, whatever the case', () => {
    for (const c of ['DE', 'fr', ' nl ', 'NO', 'IS', 'LI', 'GB', 'CH']) expect(isChatRegionBlocked(c)).toBe(true)
  })

  it('allows Ukraine, the US and the unknown / Tor markers', () => {
    for (const c of ['UA', 'US', 'TR', 'XX', 'T1']) expect(isChatRegionBlocked(c)).toBe(false)
  })

  it('allows a missing header (local dev, no Cloudflare)', () => {
    expect(isChatRegionBlocked(undefined)).toBe(false)
    expect(isChatRegionBlocked(null)).toBe(false)
    expect(isChatRegionBlocked('')).toBe(false)
  })

  it('lists 32 countries: EU 27 + IS LI NO + GB + CH', () => {
    expect(new Set(CHAT_BLOCKED_COUNTRIES).size).toBe(32)
    expect(CHAT_BLOCKED_COUNTRIES).not.toContain('UA')
  })
})

describe('chatRequestSchema', () => {
  const user = { role: 'user', content: 'Hello' }

  it('accepts a history ending with the user and defaults the language', () => {
    const r = chatRequestSchema.parse({ messages: [user, { role: 'assistant', content: 'Hi' }, user] })
    expect(r.lang).toBe('ua')
  })

  it('rejects an empty history, a last assistant message and oversized input', () => {
    expect(chatRequestSchema.safeParse({ messages: [] }).success).toBe(false)
    expect(chatRequestSchema.safeParse({ messages: [user, { role: 'assistant', content: 'Hi' }] }).success).toBe(false)
    expect(chatRequestSchema.safeParse({ messages: [{ role: 'user', content: 'x'.repeat(1001) }] }).success).toBe(false)
    expect(chatRequestSchema.safeParse({ messages: Array.from({ length: 13 }, () => user) }).success).toBe(false)
  })
})

describe('chatEventSchema', () => {
  it('only lets a source chip point at an internal path', () => {
    const ok = { type: 'sources', sources: [{ title: 'Golf', url: '/cars/volkswagen/golf' }] }
    const bad = { type: 'sources', sources: [{ title: 'x', url: 'https://evil.example' }] }
    expect(chatEventSchema.safeParse(ok).success).toBe(true)
    expect(chatEventSchema.safeParse(bad).success).toBe(false)
  })
})
