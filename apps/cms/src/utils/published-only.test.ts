import { describe, expect, it } from 'vitest'
import {
  allowsCreateRequest,
  allowsRequest,
  CONTENT_API_TOKEN_STRATEGY,
  DRAFT_CREATE_POLICY,
  DRAFT_CREATE_ROUTE,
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

describe('draft-create-only policy', () => {
  const token = (query: Record<string, unknown>) => ({
    state: { auth: { strategy: { name: CONTENT_API_TOKEN_STRATEGY } } },
    request: { query }
  })

  it('lets a content API token create a draft (explicit status=draft)', () => {
    expect(allowsCreateRequest(token({ status: 'draft' }))).toBe(true)
    expect(allowsCreateRequest(token({ locale: 'uk', status: 'draft' }))).toBe(true)
  })

  it('refuses a token that asks to publish on create, omits the status (Strapi 5 would publish) or sends anything else', () => {
    expect(allowsCreateRequest(token({}))).toBe(false)
    expect(allowsCreateRequest(token({ status: 'published' }))).toBe(false)
    expect(allowsCreateRequest(token({ status: ['draft', 'published'] }))).toBe(false)
    expect(allowsCreateRequest(token({ status: '' }))).toBe(false)
  })

  it('refuses anonymous visitors and users-permissions users, even for a draft', () => {
    expect(allowsCreateRequest(anonymous({}))).toBe(false)
    expect(allowsCreateRequest(anonymous({ status: 'draft' }))).toBe(false)
    const user = { state: { auth: { strategy: { name: 'users-permissions' } } }, request: { query: {} } }
    expect(allowsCreateRequest(user)).toBe(false)
  })

  it('is registered under the global policy name', () => {
    expect(DRAFT_CREATE_ROUTE.policies).toEqual([DRAFT_CREATE_POLICY])
  })
})
