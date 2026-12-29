import { describe, expect, it } from 'vitest'

import { PARTNER_KEY_NAME_MAX, partnerKeyCreateRequestSchema } from './partners.js'

describe('partnerKeyCreateRequestSchema', () => {
  it('trims the name', () => {
    expect(partnerKeyCreateRequestSchema.parse({ name: '  My shop ' })).toEqual({ name: 'My shop' })
  })

  it.each(['', '   ', 'x'.repeat(PARTNER_KEY_NAME_MAX + 1)])('rejects %j', name => {
    expect(partnerKeyCreateRequestSchema.safeParse({ name }).success).toBe(false)
  })

  it('accepts a name at the limit', () => {
    expect(partnerKeyCreateRequestSchema.safeParse({ name: 'x'.repeat(PARTNER_KEY_NAME_MAX) }).success).toBe(true)
  })
})
