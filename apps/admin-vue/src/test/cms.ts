import { vi } from 'vitest'

import { jsonResponse } from '@/test/session'

/** A Strapi 5 entry as the api proxy passes it through (flat, with the system fields). */
export const strapiEntryFixture = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  documentId: 'doc-1',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  publishedAt: null,
  locale: 'uk',
  title: 'First draft',
  ...overrides
})

/** A list envelope with `total` documents (only the first entry is materialized, like a `pageSize=1` count query). */
export const listBody = (total: number) => ({
  data: total > 0 ? [strapiEntryFixture()] : [],
  meta: { pagination: { page: 1, pageSize: 1, pageCount: total, total } }
})

/** The URL string of whatever was passed as `fetch`'s first argument. */
export const urlOf = (input: RequestInfo | URL): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url

/** Stubs `fetch` with a handler that sees the URL string; returns the mock so a test can assert the calls. */
export function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const mock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => Promise.resolve(handler(urlOf(input), init)))
  vi.stubGlobal('fetch', mock)
  return mock
}

/** Answers `GET /api/admin/cms/:type?status=...` with the totals of `counts[status]`; any other URL is a 404. */
export const cmsCountsHandler =
  (counts: { draft: number; published: number }) =>
  (url: string): Response => {
    const status = new URL(url, 'http://localhost').searchParams.get('status')
    if (url.startsWith('/api/admin/cms/') && (status === 'draft' || status === 'published'))
      return jsonResponse(listBody(counts[status]))
    return jsonResponse({}, 404)
  }
