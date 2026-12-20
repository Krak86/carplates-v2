import { describe, expect, it, vi } from 'vitest'

import { fetchJson, HttpStatusError } from './http.ts'

const res = (status: number, body: unknown = {}, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers })

describe('fetchJson', () => {
  it('returns the parsed body and identifies the build in the user agent', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(200, { a: 1 }))
    expect(await fetchJson('https://x.example/a', { fetchImpl })).toEqual({ a: 1 })
    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit
    expect((init.headers as Record<string, string>)['user-agent']).toBe('carsua-landing-build')
  })

  it('retries 429 honouring Retry-After, then gives up with the last error', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)
    const fetchImpl = vi.fn().mockResolvedValue(res(429, {}, { 'retry-after': '2' }))
    await expect(fetchJson('https://x.example/a', { fetchImpl, sleep, attempts: 3 })).rejects.toBeInstanceOf(
      HttpStatusError
    )
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(sleep).toHaveBeenNthCalledWith(1, 2000)
  })

  it('retries a network error with exponential back-off', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(res(200, { ok: true }))
    expect(await fetchJson('https://x.example/a', { fetchImpl, sleep, backoffMs: 100 })).toEqual({ ok: true })
    expect(sleep).toHaveBeenCalledWith(100)
  })

  it('does not retry a 404', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(404))
    await expect(fetchJson('https://x.example/a', { fetchImpl })).rejects.toMatchObject({ status: 404 })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})
