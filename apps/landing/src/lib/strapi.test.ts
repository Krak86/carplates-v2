import { describe, expect, it, vi, type Mock } from 'vitest'

import type { FetchLike } from './http.ts'
import { absoluteMediaUrl, COLLECTIONS, dataStorySchema, faqSchema, fetchPublished } from './strapi.ts'

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const page = (data: unknown[], pageNo = 1, pageCount = 1) => ({
  data,
  meta: { pagination: { page: pageNo, pageCount, total: data.length } }
})

const faq = (n: number) => ({
  id: n,
  documentId: `doc${n}`,
  locale: 'uk',
  publishedAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
  question: `Q${n}`,
  answer: [{ type: 'paragraph', children: [{ type: 'text', text: 'A' }] }],
  category: 'plates',
  order: n
})

const config = (fetchImpl: Mock<FetchLike>) => ({
  baseUrl: 'https://cms.example',
  token: 'tok',
  fetchImpl,
  sleep: () => Promise.resolve()
})

describe('fetchPublished', () => {
  it('always asks for published content in one locale, with the token', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json(page([faq(1)])))
    const out = await fetchPublished(config(fetchImpl), COLLECTIONS.faqs, 'uk', faqSchema)
    expect(out).toHaveLength(1)
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    const params = new URL(url).searchParams
    expect(new URL(url).pathname).toBe('/api/faqs')
    expect(params.get('status')).toBe('published')
    expect(params.get('locale')).toBe('uk')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok')
  })

  it('sends no Authorization header without a token', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json(page([])))
    await fetchPublished({ ...config(fetchImpl), token: undefined }, COLLECTIONS.faqs, 'ru', faqSchema)
    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit
    expect((init.headers as Record<string, string>).authorization).toBeUndefined()
  })

  it('returns an empty list when nothing is published (the empty-state path)', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json(page([], 1, 0)))
    expect(await fetchPublished(config(fetchImpl), COLLECTIONS.articles, 'en', faqSchema)).toEqual([])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('follows pagination', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json(page([faq(1)], 1, 2)))
      .mockResolvedValueOnce(json(page([faq(2)], 2, 2)))
    const out = await fetchPublished(config(fetchImpl), COLLECTIONS.faqs, 'uk', faqSchema)
    expect(out.map(f => f.question)).toEqual(['Q1', 'Q2'])
    expect(new URL(fetchImpl.mock.calls[1]?.[0] as string).searchParams.get('pagination[page]')).toBe('2')
  })

  it('populates the dynamic zone and media of data stories', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json(page([])))
    await fetchPublished(config(fetchImpl), COLLECTIONS.dataStories, 'uk', dataStorySchema)
    const params = new URL(fetchImpl.mock.calls[0]?.[0] as string).searchParams
    expect(params.get('populate[blocks]')).toBe('true')
    expect(params.get('populate[cover]')).toBe('true')
  })

  it('fails the build on a draft that slipped through (no publishedAt)', async () => {
    const draft = { ...faq(1), publishedAt: null }
    const fetchImpl = vi.fn().mockResolvedValue(json(page([draft])))
    await expect(fetchPublished(config(fetchImpl), COLLECTIONS.faqs, 'uk', faqSchema)).rejects.toThrow(
      /failed validation/
    )
  })

  it('fails on a malformed page body and on a non-retryable status', async () => {
    await expect(
      fetchPublished(config(vi.fn().mockResolvedValue(json({ nope: true }))), COLLECTIONS.faqs, 'uk', faqSchema)
    ).rejects.toThrow()
    const forbidden = vi.fn().mockResolvedValue(json({ error: 'x' }, 403))
    await expect(fetchPublished(config(forbidden), COLLECTIONS.faqs, 'uk', faqSchema)).rejects.toThrow(/403/)
    expect(forbidden).toHaveBeenCalledTimes(1)
  })

  it('retries a 5xx and then succeeds', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json(page([faq(1)])))
    expect(await fetchPublished(config(fetchImpl), COLLECTIONS.faqs, 'uk', faqSchema)).toHaveLength(1)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
})

describe('data story blocks', () => {
  it('parses rich-text and stat components of the dynamic zone', () => {
    const story = dataStorySchema.parse({
      documentId: 'd',
      locale: 'uk',
      publishedAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      title: 'T',
      slug: 't',
      summary: null,
      brandSlug: 'volkswagen',
      regionSlug: null,
      cover: null,
      blocks: [
        {
          __component: 'blocks.rich-text',
          id: 1,
          body: [{ type: 'paragraph', children: [{ type: 'text', text: 'x' }] }]
        },
        { __component: 'blocks.stat', id: 2, label: 'Cars', value: '1 456 157', unit: null, note: null }
      ]
    })
    expect(story.blocks).toHaveLength(2)
  })

  it('rejects an unknown component', () => {
    const result = dataStorySchema.safeParse({
      documentId: 'd',
      locale: 'uk',
      publishedAt: 'x',
      updatedAt: 'x',
      title: 'T',
      slug: 't',
      blocks: [{ __component: 'blocks.video', id: 1 }]
    })
    expect(result.success).toBe(false)
  })
})

describe('absoluteMediaUrl', () => {
  it('keeps absolute urls and resolves relative ones against the CMS', () => {
    expect(absoluteMediaUrl('https://cms.example', 'https://media.carsua.app/a.jpg')).toBe(
      'https://media.carsua.app/a.jpg'
    )
    expect(absoluteMediaUrl('https://cms.example', '/uploads/a.jpg')).toBe('https://cms.example/uploads/a.jpg')
  })
})
