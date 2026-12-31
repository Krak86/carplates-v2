import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/stores/auth'
import { adminSession, anonymousSession, jsonResponse } from '@/test/session'

describe('auth store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts idle and anonymous', () => {
    const auth = useAuthStore()
    expect(auth.status).toBe('idle')
    expect(auth.user).toBeNull()
    expect(auth.isAdmin).toBe(false)
  })

  it('keeps an anonymous 200 as ready, not admin', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(anonymousSession))
    vi.stubGlobal('fetch', fetchMock)
    const auth = useAuthStore()
    await auth.load()
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me', { credentials: 'same-origin' })
    expect(auth.status).toBe('ready')
    expect(auth.isAdmin).toBe(false)
  })

  it('detects an admin and shows the email, else the name', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(adminSession)))
    const auth = useAuthStore()
    await auth.load()
    expect(auth.isAdmin).toBe(true)
    expect(auth.displayName).toBe('ada@example.com')

    auth.user = { ...adminSession.user, email: null }
    expect(auth.displayName).toBe('Ada Admin')
  })

  it('does not treat a signed-in non-admin as admin', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ user: { ...adminSession.user, role: 'user' } })))
    const auth = useAuthStore()
    await auth.load()
    expect(auth.status).toBe('ready')
    expect(auth.isAdmin).toBe(false)
  })

  it.each([
    ['a network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a 500', () => Promise.resolve(jsonResponse({}, 500))],
    ['a body that breaks the schema', () => Promise.resolve(jsonResponse({ user: { role: 'admin' } }))]
  ])('fails on %s', async (_label, answer) => {
    vi.stubGlobal('fetch', vi.fn(answer))
    const auth = useAuthStore()
    await auth.load()
    expect(auth.status).toBe('failed')
    expect(auth.user).toBeNull()
    expect(auth.isAdmin).toBe(false)
  })
})
