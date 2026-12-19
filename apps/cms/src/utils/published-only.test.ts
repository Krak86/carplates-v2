import { describe, expect, it } from 'vitest'
import {
  allowsRequest,
  CONTENT_API_TOKEN_STRATEGY,
  PUBLISHED_ONLY_POLICY,
  PUBLISHED_ONLY_ROUTE
} from './published-only'

const anonymous = (query: Record<string, unknown>) => ({ state: {}, request: { query } })

describe('published-only policy', () => {
  it('lets a plain or published request through', () => {
    expect(allowsRequest(anonymous({}))).toBe(true)
    expect(allowsRequest(anonymous({ locale: 'ru', status: 'published' }))).toBe(true)
  })

  it('refuses drafts and anything else for anonymous visitors', () => {
    expect(allowsRequest(anonymous({ status: 'draft' }))).toBe(false)
    expect(allowsRequest(anonymous({ status: ['published', 'draft'] }))).toBe(false)
    expect(allowsRequest(anonymous({ status: '' }))).toBe(false)
  })

  it('refuses drafts for a users-permissions user too', () => {
    const ctx = {
      state: { auth: { strategy: { name: 'users-permissions' } } },
      request: { query: { status: 'draft' } }
    }
    expect(allowsRequest(ctx)).toBe(false)
  })

  it('lets a content API token read drafts (builds, previews)', () => {
    const ctx = {
      state: { auth: { strategy: { name: CONTENT_API_TOKEN_STRATEGY } } },
      request: { query: { status: 'draft' } }
    }
    expect(allowsRequest(ctx)).toBe(true)
  })

  it('is registered under the global policy name', () => {
    expect(PUBLISHED_ONLY_ROUTE.policies).toEqual([PUBLISHED_ONLY_POLICY])
    expect(PUBLISHED_ONLY_POLICY).toBe('global::published-only')
  })
})
