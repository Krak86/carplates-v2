import { afterEach, describe, expect, it, vi } from 'vitest'

import { CarapisProvider } from './carapis.provider.js'
import { MarketUpstreamError } from './market-provider.js'

vi.stubEnv('CARAPIS_API_KEY', 'test-key')

const stub = (impl: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(impl))

const kindOf = async (p: Promise<unknown>): Promise<string | undefined> => {
  try {
    await p
  } catch (err) {
    return err instanceof MarketUpstreamError ? err.reason : 'other'
  }
  return undefined
}

afterEach(() => vi.unstubAllGlobals())

describe('CarapisProvider upstream mapping', () => {
  it('sends the key as X-API-Key only', async () => {
    stub(async () => new Response('{"results":[]}'))
    await new CarapisProvider().modelSlug('bmw', 'x5')
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? []
    expect(String(url)).not.toContain('test-key')
    expect((init?.headers as Record<string, string>)['X-API-Key']).toBe('test-key')
  })

  it.each([
    [429, 'rate'],
    [500, 'unavailable'],
    [503, 'unavailable'],
    [400, 'rejected'],
    [401, 'rejected'],
    [403, 'rejected']
  ])('maps HTTP %i to the %s kind', async (status, kind) => {
    stub(async () => new Response('{}', { status }))
    expect(await kindOf(new CarapisProvider().modelSlug('bmw', 'x5'))).toBe(kind)
  })

  it('treats an unreachable host, a non-JSON body and an oversized body as unavailable', async () => {
    stub(async () => Promise.reject(new TypeError('fetch failed')))
    expect(await kindOf(new CarapisProvider().modelSlug('bmw', 'x5'))).toBe('unavailable')
    stub(async () => new Response('<html>'))
    expect(await kindOf(new CarapisProvider().modelSlug('bmw', 'x5'))).toBe('unavailable')
    stub(async () => new Response('{}', { headers: { 'content-length': String(64 * 1024 * 1024) } }))
    expect(await kindOf(new CarapisProvider().modelSlug('bmw', 'x5'))).toBe('unavailable')
  })
})
