import { describe, expect, it } from 'vitest'

import { parseSessionUser } from '@/lib/session-user'

describe('parseSessionUser', () => {
  it('keeps only the fields the console reads', () => {
    const session = { user: { id: 'u1', email: 'a@example.com', name: 'A', image: null, emailVerified: true } }
    expect(parseSessionUser(session)).toEqual({ email: 'a@example.com', name: 'A', image: null })
  })

  it('is null without a session or with a malformed user', () => {
    expect(parseSessionUser(null)).toBeNull()
    expect(parseSessionUser({ user: { name: 'no email' } })).toBeNull()
    expect(parseSessionUser({ user: undefined })).toBeNull()
  })
})
