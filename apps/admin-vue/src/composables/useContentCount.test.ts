import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, shallowRef } from 'vue'
import type { AdminCmsType } from '@carplates/shared'

import { fetchContentCount, useContentCount } from '@/composables/useContentCount'
import { cmsKeys } from '@/lib/query-keys'
import { StrapiError } from '@/lib/strapi'
import { cmsCountsHandler, listBody, stubFetch, urlOf } from '@/test/cms'
import { withQuery } from '@/test/query'
import { jsonResponse } from '@/test/session'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchContentCount', () => {
  it('reads the totals of a draft and a published page of size 1', async () => {
    const fetchMock = stubFetch(cmsCountsHandler({ draft: 9, published: 6 }))
    expect(await fetchContentCount('articles')).toEqual({ documents: 9, published: 6, unpublished: 3 })
    const urls = fetchMock.mock.calls.map(([url]) => urlOf(url)).sort()
    expect(urls).toEqual([
      '/api/admin/cms/articles?status=draft&page=1&pageSize=1',
      '/api/admin/cms/articles?status=published&page=1&pageSize=1'
    ])
  })

  it('never reports a negative queue when the published total is momentarily ahead', async () => {
    stubFetch(cmsCountsHandler({ draft: 2, published: 3 }))
    expect((await fetchContentCount('faqs')).unpublished).toBe(0)
  })

  it('rejects when either call fails', async () => {
    stubFetch(url => (url.includes('status=published') ? jsonResponse({}, 503) : jsonResponse(listBody(1))))
    await expect(fetchContentCount('faqs')).rejects.toMatchObject({ kind: 'status', status: 503 })
  })
})

describe('useContentCount', () => {
  it('resolves to the counts and caches them under the type key', async () => {
    stubFetch(cmsCountsHandler({ draft: 5, published: 5 }))
    const { result, client } = withQuery(() => useContentCount('data-stories'))
    await vi.waitFor(() => {
      expect(result.isSuccess.value).toBe(true)
    })
    expect(result.data.value).toEqual({ documents: 5, published: 5, unpublished: 0 })
    expect(client.getQueryData(cmsKeys.count('data-stories'))).toEqual({ documents: 5, published: 5, unpublished: 0 })
  })

  it('starts pending before the answer arrives', () => {
    stubFetch(() => new Promise<Response>(() => undefined))
    const { result } = withQuery(() => useContentCount('articles'))
    expect(result.isPending.value).toBe(true)
    expect(result.data.value).toBeUndefined()
  })

  it('follows a reactive type: a new type is a new query with its own data', async () => {
    const counts: Record<AdminCmsType, number> = { articles: 1, 'data-stories': 2, faqs: 3, 'landing-blocks': 4 }
    stubFetch(url => {
      const type = /\/cms\/([a-z-]+)\?/.exec(url)?.[1] as AdminCmsType
      return jsonResponse(listBody(counts[type]))
    })
    const type = shallowRef<AdminCmsType>('articles')
    const { result } = withQuery(() => useContentCount(type))
    await vi.waitFor(() => {
      expect(result.data.value?.documents).toBe(1)
    })

    type.value = 'faqs'
    await nextTick()
    await vi.waitFor(() => {
      expect(result.data.value?.documents).toBe(3)
    })
  })

  it('surfaces a StrapiError for a refused session (no retry) and for a malformed answer', async () => {
    stubFetch(() => jsonResponse({ message: 'Forbidden' }, 403))
    const denied = withQuery(() => useContentCount('articles'))
    await vi.waitFor(() => {
      expect(denied.result.isError.value).toBe(true)
    })
    expect(denied.result.error.value).toBeInstanceOf(StrapiError)
    expect(denied.result.error.value).toMatchObject({ kind: 'status', status: 403 })

    stubFetch(() => jsonResponse({ data: [{ id: 'x' }], meta: {} }))
    const malformed = withQuery(() => useContentCount('articles'))
    await vi.waitFor(() => {
      expect(malformed.result.isError.value).toBe(true)
    })
    expect(malformed.result.error.value).toMatchObject({ kind: 'schema' })
  })
})
