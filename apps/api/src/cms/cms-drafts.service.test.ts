import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminCmsQuery } from '@carplates/shared'

import { buildCmsListUrl, CmsDraftsService } from './cms-drafts.service.js'

const env = vi.hoisted(() => ({}) as { CMS_URL?: string; CMS_DRAFTS_TOKEN?: string })
vi.mock(import('@/env.js'), async importOriginal => ({
  ...(await importOriginal<typeof import('@/env.js')>()),
  loadEnv: () => env as never
}))

const query: AdminCmsQuery = { status: 'draft', page: 2, pageSize: 10 }
const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const entry = {
  id: 1,
  documentId: 'abc',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  publishedAt: null,
  locale: 'uk',
  title: 'Draft'
}
const list = { data: [entry], meta: { pagination: { page: 2, pageSize: 10, pageCount: 3, total: 21 } } }

describe('buildCmsListUrl', () => {
  it('builds the Strapi 5 REST list URL (status, pagination with a total, newest edit first)', () => {
    const url = buildCmsListUrl('http://cms:1337', 'data-stories', query)
    expect(url.origin + url.pathname).toBe('http://cms:1337/api/data-stories')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      status: 'draft',
      'pagination[page]': '2',
      'pagination[pageSize]': '10',
      'pagination[withCount]': 'true',
      sort: 'updatedAt:desc'
    })
  })

  it('keeps a path on the base URL out of the way (the type is always /api/<type>)', () => {
    expect(buildCmsListUrl('http://cms:1337/ignored', 'faqs', query).pathname).toBe('/api/faqs')
  })
})

describe('CmsDraftsService', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    env.CMS_URL = 'http://cms:1337'
    env.CMS_DRAFTS_TOKEN = 'read-only-token'
  })
  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('answers 503 without a base URL or without a token, and never calls out', async () => {
    for (const unset of ['CMS_URL', 'CMS_DRAFTS_TOKEN'] as const) {
      env.CMS_URL = 'http://cms:1337'
      env.CMS_DRAFTS_TOKEN = 'read-only-token'
      env[unset] = undefined
      await expect(new CmsDraftsService().list('articles', query)).rejects.toBeInstanceOf(ServiceUnavailableException)
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends the token as a Bearer header (not in the URL) and returns the parsed envelope with loose fields kept', async () => {
    fetchMock.mockResolvedValue(json(list))
    const res = await new CmsDraftsService().list('articles', query)
    expect(res.data[0]).toMatchObject({ documentId: 'abc', title: 'Draft' })
    expect(res.meta.pagination.total).toBe(21)

    const [target, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
    expect(target.href).not.toContain('read-only-token')
    expect(target.searchParams.get('status')).toBe('draft')
    expect(init.method).toBe('GET')
    expect(init.headers).toMatchObject({ Authorization: 'Bearer read-only-token' })
  })

  it('answers 502 with a fixed message for an upstream error, a network failure and a malformed body', async () => {
    const bad: Array<() => void> = [
      () => fetchMock.mockResolvedValueOnce(json({ error: { message: 'Forbidden: token read-only-token' } }, 403)),
      () => fetchMock.mockRejectedValueOnce(new TypeError('connect ECONNREFUSED 10.0.0.1:1337')),
      () => fetchMock.mockResolvedValueOnce(json({ data: [{ id: 'not-a-number' }], meta: {} }))
    ]
    for (const arrange of bad) {
      arrange()
      const err = await new CmsDraftsService().list('faqs', query).catch((e: unknown) => e)
      expect(err).toBeInstanceOf(BadGatewayException)
      expect(JSON.stringify((err as BadGatewayException).getResponse())).not.toContain('read-only-token')
    }
  })
})
