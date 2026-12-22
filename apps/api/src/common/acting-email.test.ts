import { describe, expect, it } from 'vitest'

import { readActingEmail } from './acting-email.js'

describe('readActingEmail', () => {
  it('returns the email when the service token was valid', () => {
    expect(readActingEmail('admin@example.com', true)).toBe('admin@example.com')
  })

  it('ignores the header without a valid service token', () => {
    expect(readActingEmail('admin@example.com', false)).toBeNull()
  })

  it('ignores a missing, repeated or malformed value', () => {
    expect(readActingEmail(undefined, true)).toBeNull()
    expect(readActingEmail(['a@example.com', 'b@example.com'], true)).toBeNull()
    expect(readActingEmail('not an email', true)).toBeNull()
    expect(readActingEmail('', true)).toBeNull()
    expect(readActingEmail(`${'a'.repeat(250)}@example.com`, true)).toBeNull()
  })
})
