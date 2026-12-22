import { describe, expect, it, vi } from 'vitest'

import { admitUser, signInErrorMessage } from '@/lib/admission'
import type { AdminCheckResult } from '@/lib/admin-check'

const verified = { email: 'admin@example.com', emailVerified: true, name: 'Admin' }

describe('admitUser', () => {
  it('admits an admin and asks the API with the verified email', async () => {
    const check = vi.fn(async (): Promise<AdminCheckResult> => 'admin')
    expect(await admitUser(verified, check)).toBeUndefined()
    expect(check).toHaveBeenCalledWith('admin@example.com')
  })

  it('refuses a non-admin', async () => {
    expect(await admitUser(verified, async () => 'not-admin')).toMatchObject({ error: 'not_admin' })
  })

  it('refuses when the API cannot answer', async () => {
    expect(await admitUser(verified, async () => 'unavailable')).toMatchObject({ error: 'check_unavailable' })
  })

  it('refuses an unverified or missing email without calling the API', async () => {
    const check = vi.fn(async (): Promise<AdminCheckResult> => 'admin')
    for (const user of [
      { ...verified, emailVerified: false },
      { email: verified.email },
      { emailVerified: true },
      null
    ]) {
      expect(await admitUser(user, check)).toMatchObject({ error: 'invalid_account' })
    }
    expect(check).not.toHaveBeenCalled()
  })
})

describe('signInErrorMessage', () => {
  it('maps the known codes and gives unknown ones a generic line', () => {
    expect(signInErrorMessage('not_admin')).toBe('This Google account is not an admin of carsua.app.')
    expect(signInErrorMessage('access_denied')).toBe('Sign-in failed. Try again.')
    expect(signInErrorMessage('toString')).toBe('Sign-in failed. Try again.')
  })

  it('has no message without a code', () => {
    expect(signInErrorMessage(undefined)).toBeUndefined()
    expect(signInErrorMessage('')).toBeUndefined()
  })
})
