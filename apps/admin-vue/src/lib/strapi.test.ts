import { strapiEntrySchema } from '@carplates/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { cmsListUrl, fetchAllCmsEntries, fetchCmsList, StrapiError } from '@/lib/strapi'
import { listBody, strapiEntryFixture, stubFetch } from '@/test/cms'
import { jsonResponse } from '@/test/session'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('cmsListUrl', () => {
  it('defaults to the first page of drafts', () => {
    expect(cmsListUrl('articles')).toBe('/api/admin/cms/articles?status=draft&page=1&pageSize=25')
  })

  it('carries status and pagination for the type', () => {
    expect(cmsListUrl('data-stories', { status: 'published', page: 3, pageSize: 10 })).toBe(
      '/api/admin/cms/data-stories?status=published&page=3&pageSize=10'
    )
  })

  it('refuses a query the api would reject, before any request', () => {
    expect(() => cmsListUrl('faqs', { pageSize: 101 })).toThrow()
    expect(() => cmsListUrl('faqs', { page: 0 })).toThrow()
  })
})

describe('fetchCmsList', () => {
  it('sends a same-origin credentialed JSON request and returns the validated envelope', async () => {
    const fetchMock = stubFetch(() => jsonResponse(listBody(4)))
    const list = await fetchCmsList('articles', strapiEntrySchema, { status: 'draft', pageSize: 1 })
    expect(list.meta.pagination.total).toBe(4)
    expect(list.data[0]?.documentId).toBe('doc-1')
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/cms/articles?status=draft&page=1&pageSize=1', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: undefined
    })
  })

  it('types the fields a caller adds to the entry schema', async () => {
    stubFetch(() => jsonResponse(listBody(1)))
    const titled = strapiEntrySchema.extend({ title: z.string() })
    const list = await fetchCmsList('articles', titled)
    expect(list.data[0]?.title).toBe('First draft')
  })

  it('keeps the entry fields a schema does not know (loose), so a page can read them later', async () => {
    stubFetch(() => jsonResponse({ ...listBody(1), data: [strapiEntryFixture({ slug: 'a-b' })] }))
    const list = await fetchCmsList('articles', strapiEntrySchema)
    expect(list.data[0]).toMatchObject({ slug: 'a-b' })
  })

  it.each([401, 403, 502, 503])('turns a %i into a StrapiError(status) carrying the code', async code => {
    stubFetch(() => jsonResponse({ error: 'x' }, code))
    await expect(fetchCmsList('faqs', strapiEntrySchema)).rejects.toMatchObject({
      name: 'StrapiError',
      kind: 'status',
      status: code
    })
  })

  it('turns a network failure into StrapiError(network) without leaking its message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('connect ECONNREFUSED 10.0.0.1')))
    const error = await fetchCmsList('faqs', strapiEntrySchema).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(StrapiError)
    expect(error).toMatchObject({ kind: 'network', status: undefined })
    expect((error as StrapiError).message).not.toContain('10.0.0.1')
  })

  it('keeps an abort an abort (a cancelled query is not a failure)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError')))
    await expect(fetchCmsList('faqs', strapiEntrySchema)).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('passes the abort signal to fetch', async () => {
    const fetchMock = stubFetch(() => jsonResponse(listBody(0)))
    const controller = new AbortController()
    await fetchCmsList('faqs', strapiEntrySchema, {}, controller.signal)
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ signal: controller.signal })
  })

  it.each([
    ['an entry without a documentId', { ...listBody(1), data: [strapiEntryFixture({ documentId: undefined })] }],
    ['a string id', { ...listBody(1), data: [strapiEntryFixture({ id: '1' })] }],
    ['no pagination meta', { data: [], meta: {} }],
    ['no envelope', { entries: [] }],
    ['a null body', null]
  ])('fails with StrapiError(schema) on %s', async (_label, body) => {
    stubFetch(() => jsonResponse(body))
    await expect(fetchCmsList('articles', strapiEntrySchema)).rejects.toMatchObject({ kind: 'schema', status: 200 })
  })

  it('fails with StrapiError(schema) when the body is not JSON', async () => {
    stubFetch(() => new Response('<html>Bad gateway</html>', { status: 200 }))
    await expect(fetchCmsList('articles', strapiEntrySchema)).rejects.toMatchObject({ kind: 'schema' })
  })

  it('fails when the caller schema rejects a field (a Zod failure in the entry)', async () => {
    stubFetch(() => jsonResponse(listBody(1)))
    const strict = strapiEntrySchema.extend({ title: z.number() })
    await expect(fetchCmsList('articles', strict)).rejects.toMatchObject({ kind: 'schema' })
  })
})

describe('fetchAllCmsEntries', () => {
  const pageOf = (url: string, pageCount: number) => {
    const page = Number(new URL(url, 'http://localhost').searchParams.get('page'))
    return jsonResponse({
      data: [strapiEntryFixture({ id: page, documentId: `doc-${page}` })],
      meta: { pagination: { page, pageSize: 100, pageCount, total: pageCount } }
    })
  }

  it('reads every page named by pageCount, in order, 100 entries at a time', async () => {
    const fetchMock = stubFetch(url => pageOf(url, 3))
    const entries = await fetchAllCmsEntries('data-stories', strapiEntrySchema, 'published')
    expect(entries.map(e => e.documentId)).toEqual(['doc-1', 'doc-2', 'doc-3'])
    expect(fetchMock.mock.calls.map(c => c[0])).toEqual([
      '/api/admin/cms/data-stories?status=published&page=1&pageSize=100',
      '/api/admin/cms/data-stories?status=published&page=2&pageSize=100',
      '/api/admin/cms/data-stories?status=published&page=3&pageSize=100'
    ])
  })

  it('makes one request for a single page and none extra for an empty list', async () => {
    const one = stubFetch(url => pageOf(url, 1))
    await fetchAllCmsEntries('faqs', strapiEntrySchema, 'draft')
    expect(one).toHaveBeenCalledTimes(1)

    const none = stubFetch(() =>
      jsonResponse({ data: [], meta: { pagination: { page: 1, pageSize: 100, pageCount: 0, total: 0 } } })
    )
    await expect(fetchAllCmsEntries('faqs', strapiEntrySchema, 'draft')).resolves.toEqual([])
    expect(none).toHaveBeenCalledTimes(1)
  })

  it('fails when a later page fails', async () => {
    stubFetch(url => (url.includes('page=2') ? jsonResponse({}, 502) : pageOf(url, 2)))
    await expect(fetchAllCmsEntries('faqs', strapiEntrySchema, 'draft')).rejects.toMatchObject({ status: 502 })
  })
})
