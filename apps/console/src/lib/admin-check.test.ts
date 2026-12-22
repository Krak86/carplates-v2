import { afterEach, describe, expect, it, vi } from 'vitest'

import { adminCheckUrl, checkAdmin } from '@/lib/admin-check'

const config = { apiUrl: 'https://carsua.app', serviceToken: 't'.repeat(32) }

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

afterEach(() => {
  vi.restoreAllMocks()
})

describe('adminCheckUrl', () => {
  it('builds the check URL and encodes the email', () => {
    expect(adminCheckUrl('https://carsua.app', 'a+b@example.com')).toBe(
      'https://carsua.app/api/admin/check?email=a%2Bb%40example.com'
    )
  })
})

describe('checkAdmin', () => {
  it('sends the service token and maps { admin: true } to admin', async () => {
    const fetchMock = vi.fn(async () => json({ admin: true }))
    expect(await checkAdmin('a@example.com', config, fetchMock)).toBe('admin')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://carsua.app/api/admin/check?email=a%40example.com')
    expect(init.headers).toEqual({ 'x-service-token': config.serviceToken })
    expect(init.cache).toBe('no-store')
  })

  it('maps { admin: false } to not-admin', async () => {
    expect(await checkAdmin('a@example.com', config, async () => json({ admin: false }))).toBe('not-admin')
  })

  it('fails closed on a non-2xx answer (wrong token, throttle, 5xx)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    for (const status of [401, 429, 500]) {
      expect(await checkAdmin('a@example.com', config, async () => json({ admin: true }, status))).toBe('unavailable')
    }
  })

  it('fails closed on a body that is not { admin: boolean }', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    for (const body of [{ admin: 'yes' }, {}, [], null, 'admin']) {
      expect(await checkAdmin('a@example.com', config, async () => json(body))).toBe('unavailable')
    }
    expect(await checkAdmin('a@example.com', config, async () => new Response('<html>', { status: 200 }))).toBe(
      'unavailable'
    )
  })

  it('fails closed when the request throws (network down, timeout)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const failing = vi.fn(async () => {
      throw new TypeError('fetch failed')
    })
    expect(await checkAdmin('a@example.com', config, failing)).toBe('unavailable')
  })
})
