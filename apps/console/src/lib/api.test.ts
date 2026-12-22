import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { actingHeaders, ApiError, apiGet, apiUrl, graphqlUrl, serviceHeaders } from '@/lib/api'

const config = { apiUrl: 'https://carsua.app', serviceToken: 't'.repeat(32) }
const schema = z.object({ n: z.number() })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

describe('urls', () => {
  it('encodes query values', () => {
    expect(apiUrl('https://carsua.app', '/api/admin/check', { email: 'a+b@example.com' })).toBe(
      'https://carsua.app/api/admin/check?email=a%2Bb%40example.com'
    )
  })

  it('points at the GraphQL route', () => {
    expect(graphqlUrl('https://carsua.app')).toBe('https://carsua.app/api/graphql')
  })
})

describe('headers', () => {
  it('always sends the token, and the acting email only when given', () => {
    expect(serviceHeaders(config)).toEqual({ 'x-service-token': config.serviceToken })
    expect(serviceHeaders(config, 'a@example.com')).toEqual({
      'x-service-token': config.serviceToken,
      'x-acting-email': 'a@example.com'
    })
  })

  it('refuses a malformed acting email instead of sending it', () => {
    for (const bad of ['', 'not-an-email', 'a@example.com\r\nx-evil: 1']) {
      expect(() => actingHeaders(bad)).toThrow()
    }
  })
})

describe('apiGet', () => {
  it('sends the headers, and returns the parsed body', async () => {
    const fetchMock = vi.fn(async () => json({ n: 1 }))
    const result = await apiGet(config, { path: '/api/x', schema, actingEmail: 'a@example.com' }, fetchMock)
    expect(result).toEqual({ n: 1 })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://carsua.app/api/x')
    expect(init.headers).toEqual({ 'x-service-token': config.serviceToken, 'x-acting-email': 'a@example.com' })
    expect(init.cache).toBe('no-store')
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('throws ApiError with the status on a non-2xx answer', async () => {
    const error = await apiGet(config, { path: '/api/x', schema }, async () => json({ n: 1 }, 401)).catch(e => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ message: 'HTTP 401', status: 401 })
  })

  it('throws on a body that fails the schema or is not JSON', async () => {
    await expect(apiGet(config, { path: '/api/x', schema }, async () => json({ n: 'one' }))).rejects.toThrow(
      'unexpected response body'
    )
    await expect(apiGet(config, { path: '/api/x', schema }, async () => new Response('<html>'))).rejects.toThrow(
      'response is not JSON'
    )
  })

  it('throws when the request fails, without leaking the URL or token', async () => {
    const failing = async () => {
      throw new TypeError(`fetch failed ${config.serviceToken}`)
    }
    const error = await apiGet(config, { path: '/api/x', schema }, failing).catch(e => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe('request failed')
  })

  it('names a timeout', async () => {
    const timedOut = async () => {
      throw new DOMException('The operation timed out', 'TimeoutError')
    }
    await expect(apiGet(config, { path: '/api/x', schema }, timedOut)).rejects.toThrow('request timed out')
  })
})
