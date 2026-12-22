import { adminStoryDraftRequestSchema } from '@carplates/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { StrapiError } from '@/lib/strapi'
import { buildStoryDraft, createStoryDraft, storyDraftErrorText } from '@/lib/story-draft'
import { stubFetch } from '@/test/cms'
import { jsonResponse } from '@/test/session'

afterEach(() => {
  vi.unstubAllGlobals()
})

const make = { id: 'mercedes-benz', name: 'Mercedes-Benz', cars: 1_234_567, modelCount: 89 }

describe('buildStoryDraft', () => {
  it('prefills title, slug, brand slug, summary and two stats from the make', () => {
    const draft = buildStoryDraft(make)
    expect(draft.title).toBe('Mercedes-Benz в Україні')
    expect(draft.slug).toBe('mercedes-benz-ukraine')
    expect(draft.brandSlug).toBe('mercedes-benz')
    expect(draft.summary).toContain('Mercedes-Benz')
    expect(draft.summary).toMatch(/1\D234\D567/)
    expect(draft.stats).toHaveLength(2)
    expect(draft.stats?.[1]).toMatchObject({ value: '89' })
  })

  it('always satisfies the shared request contract (the same schema the api enforces)', () => {
    expect(adminStoryDraftRequestSchema.safeParse(buildStoryDraft(make)).success).toBe(true)
    expect(
      adminStoryDraftRequestSchema.safeParse(buildStoryDraft({ ...make, id: 'x', name: 'X', cars: 0, modelCount: 0 }))
        .success
    ).toBe(true)
  })
})

describe('createStoryDraft', () => {
  const request = buildStoryDraft(make)

  it('POSTs the JSON body to the api with the session cookie and returns the document id', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ documentId: 'doc9' }, 201))
    await expect(createStoryDraft(request)).resolves.toEqual({ documentId: 'doc9' })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/admin/cms/data-stories')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('same-origin')
    expect(JSON.parse(init.body as string)).toEqual(request)
  })

  it('refuses an invalid request before any network call', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ documentId: 'x' }))
    await expect(createStoryDraft({ ...request, slug: 'Bad Slug' })).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws a StrapiError with the status for a non-2xx answer, and `schema` for a bad body', async () => {
    stubFetch(() => jsonResponse({}, 503))
    await expect(createStoryDraft(request)).rejects.toMatchObject({ kind: 'status', status: 503 })
    stubFetch(() => jsonResponse({ nope: true }, 201))
    await expect(createStoryDraft(request)).rejects.toMatchObject({ kind: 'schema' })
    stubFetch(() => new Response('<html>', { status: 201 }))
    await expect(createStoryDraft(request)).rejects.toMatchObject({ kind: 'schema' })
  })

  it('maps a network failure to a StrapiError and keeps an abort an abort', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(createStoryDraft(request)).rejects.toMatchObject({ kind: 'network' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError')))
    await expect(createStoryDraft(request)).rejects.toBeInstanceOf(DOMException)
  })
})

describe('storyDraftErrorText', () => {
  it.each([
    [503, 'not configured'],
    [401, 'not an admin session'],
    [403, 'not an admin session'],
    [422, 'slug'],
    [429, 'Too many'],
    [502, 'did not accept']
  ])('explains a %i', (status, text) => {
    expect(storyDraftErrorText(new StrapiError('status', 'x', status))).toContain(text)
  })

  it('has a fallback for anything else', () => {
    expect(storyDraftErrorText(new Error('boom'))).toBe('Could not create the story.')
    expect(storyDraftErrorText(new StrapiError('network', 'x'))).toContain('did not accept')
  })
})
