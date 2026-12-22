import { describe, expect, it, vi } from 'vitest'

import { fetchDraftStory, fetchStoryListing, LIST_PAGE_SIZE, StrapiError, storyListUrl, storyUrl } from '@/lib/strapi'
import type { CmsConfig } from '@/lib/strapi'

const config: CmsConfig = { cmsUrl: 'https://cms.example.test', token: 'secret-preview-token' }

const row = (documentId: string, updatedAt: string) => ({
  id: 1,
  documentId,
  title: `Story ${documentId}`,
  slug: documentId,
  updatedAt
})

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

describe('storyListUrl', () => {
  it('asks for one locale and status, light fields, newest edit first', () => {
    const url = new URL(storyListUrl(config.cmsUrl, 'ru', 'draft'))
    expect(url.origin + url.pathname).toBe('https://cms.example.test/api/data-stories')
    expect(url.searchParams.get('locale')).toBe('ru')
    expect(url.searchParams.get('status')).toBe('draft')
    expect(url.searchParams.get('fields[0]')).toBe('title')
    expect(url.searchParams.get('sort')).toBe('updatedAt:desc')
    expect(url.searchParams.get('pagination[pageSize]')).toBe(String(LIST_PAGE_SIZE))
    expect(url.searchParams.get('populate[blocks]')).toBeNull()
  })
})

describe('storyUrl', () => {
  it('reads the draft of one document with blocks, cover and SEO, and encodes the id', () => {
    const url = new URL(storyUrl(config.cmsUrl, 'a/b?c', 'uk'))
    expect(url.pathname).toBe('/api/data-stories/a%2Fb%3Fc')
    expect(url.searchParams.get('status')).toBe('draft')
    expect(url.searchParams.get('locale')).toBe('uk')
    for (const field of ['cover', 'seo', 'blocks']) expect(url.searchParams.get(`populate[${field}]`)).toBe('true')
  })
})

describe('fetchDraftStory', () => {
  it('sends the bearer token with no-store and returns the parsed draft', async () => {
    const fetchMock = vi.fn(async () =>
      json({ data: { ...row('abc', '2026-12-22T10:00:00.000Z'), locale: 'uk', blocks: [] } })
    )
    const story = await fetchDraftStory(config, 'abc', 'uk', fetchMock as unknown as typeof fetch)
    expect(story?.title).toBe('Story abc')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/api/data-stories/abc')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer secret-preview-token')
    expect(init.cache).toBe('no-store')
  })

  it('returns null for a 404 (no such locale or document)', async () => {
    const fetchMock = vi.fn(async () => json({ error: { status: 404 } }, 404))
    expect(await fetchDraftStory(config, 'abc', 'en', fetchMock as unknown as typeof fetch)).toBeNull()
  })

  it('throws for a refused token or a server error, with a message that holds no secret or URL', async () => {
    const fetchMock = vi.fn(async () => json({ error: 'nope' }, 403))
    const attempt = fetchDraftStory(config, 'abc', 'uk', fetchMock as unknown as typeof fetch)
    await expect(attempt).rejects.toBeInstanceOf(StrapiError)
    await expect(attempt).rejects.toThrow('HTTP 403')
    await expect(attempt).rejects.not.toThrow(/secret-preview-token|cms\.example\.test/)
  })

  it('throws on a body that is not JSON or does not match the schema', async () => {
    const notJson = vi.fn(async () => new Response('<html>', { status: 200 }))
    await expect(fetchDraftStory(config, 'abc', 'uk', notJson as unknown as typeof fetch)).rejects.toThrow('not JSON')
    const wrong = vi.fn(async () => json({ data: { title: 'no id' } }))
    await expect(fetchDraftStory(config, 'abc', 'uk', wrong as unknown as typeof fetch)).rejects.toThrow('unexpected')
  })

  it('names a network failure without its cause', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('connect ECONNREFUSED https://cms.example.test with secret-preview-token')
    })
    const attempt = fetchDraftStory(config, 'abc', 'uk', fetchMock as unknown as typeof fetch)
    await expect(attempt).rejects.toThrow('request failed')
    await expect(attempt).rejects.not.toThrow(/secret-preview-token/)
  })
})

describe('fetchStoryListing', () => {
  it('marks each draft new, changed or published from the published copies', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input))
      if (url.searchParams.get('status') === 'published') {
        return json({
          data: [row('same', '2026-12-22T09:00:00.000Z'), row('moved', '2026-12-20T09:00:00.000Z')],
          meta: { pagination: { total: 2 } }
        })
      }
      return json({
        data: [
          row('fresh', '2026-12-22T11:00:00.000Z'),
          row('moved', '2026-12-22T10:00:00.000Z'),
          row('same', '2026-12-22T09:00:00.000Z')
        ],
        meta: { pagination: { total: 3 } }
      })
    })
    const listing = await fetchStoryListing(config, 'uk', fetchMock as unknown as typeof fetch)
    expect(listing.total).toBe(3)
    expect(listing.rows.map(r => [r.documentId, r.state])).toEqual([
      ['fresh', 'new'],
      ['moved', 'changed'],
      ['same', 'published']
    ])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('fails as a whole when one of the two reads fails', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) =>
      new URL(String(input)).searchParams.get('status') === 'published'
        ? json({}, 500)
        : json({ data: [], meta: { pagination: { total: 0 } } })
    )
    await expect(fetchStoryListing(config, 'uk', fetchMock as unknown as typeof fetch)).rejects.toThrow('HTTP 500')
  })
})
