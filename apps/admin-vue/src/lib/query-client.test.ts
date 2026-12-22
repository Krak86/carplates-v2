import { describe, expect, it } from 'vitest'

import { createQueryClient, shouldRetry } from '@/lib/query-client'
import { StrapiError } from '@/lib/strapi'

describe('shouldRetry', () => {
  it('retries a network failure and a 5xx, twice at most', () => {
    expect(shouldRetry(0, new StrapiError('network', 'x'))).toBe(true)
    expect(shouldRetry(1, new StrapiError('status', 'x', 502))).toBe(true)
    expect(shouldRetry(2, new StrapiError('status', 'x', 502))).toBe(false)
  })

  it('does not retry a 503: the api has no CMS configured, a retry only repeats the failure', () => {
    expect(shouldRetry(0, new StrapiError('status', 'x', 503))).toBe(false)
  })

  it('never retries what a retry cannot fix: a 4xx or a malformed answer', () => {
    for (const status of [400, 401, 403, 404])
      expect(shouldRetry(0, new StrapiError('status', 'x', status))).toBe(false)
    expect(shouldRetry(0, new StrapiError('schema', 'x', 200))).toBe(false)
  })

  it('retries an unknown error (an unexpected throw) like a network failure', () => {
    expect(shouldRetry(0, new Error('boom'))).toBe(true)
  })
})

describe('createQueryClient', () => {
  it('sets the stale time and the retry rule, and does not refetch on window focus', () => {
    const options = createQueryClient().getDefaultOptions().queries
    expect(options).toMatchObject({ staleTime: 30_000, retry: shouldRetry, refetchOnWindowFocus: false })
  })
})
