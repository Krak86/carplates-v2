import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { useCmsList } from '@/composables/useCmsList'
import { strapiEntryFixture, stubFetch } from '@/test/cms'
import { withQuery } from '@/test/query'
import { jsonResponse } from '@/test/session'

afterEach(() => {
  vi.unstubAllGlobals()
})

const page = (total: number, pageNumber: number) => ({
  data: [strapiEntryFixture({ id: pageNumber, documentId: `doc-${pageNumber}`, title: `Entry ${pageNumber}` })],
  meta: { pagination: { page: pageNumber, pageSize: 1, pageCount: total, total } }
})

describe('useCmsList', () => {
  it('loads the list of the type with the query and validates the entries', async () => {
    const fetchMock = stubFetch(() => jsonResponse(page(3, 1)))
    const { result } = withQuery(() => useCmsList('articles', { status: 'draft', page: 1, pageSize: 1 }))
    await vi.waitFor(() => {
      expect(result.data.value?.data[0]?.title).toBe('Entry 1')
    })
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/admin/cms/articles?status=draft&page=1&pageSize=1')
  })

  it('refetches when the type or the query getter changes, keeping the old page meanwhile', async () => {
    const pageNumber = ref(1)
    const type = ref<'articles' | 'faqs'>('articles')
    const fetchMock = stubFetch(url => {
      const n = Number(new URL(url, 'http://localhost').searchParams.get('page'))
      return jsonResponse(page(3, n))
    })
    const { result } = withQuery(() => useCmsList(type, () => ({ page: pageNumber.value, pageSize: 1 })))
    await vi.waitFor(() => {
      expect(result.data.value?.data[0]?.title).toBe('Entry 1')
    })

    pageNumber.value = 2
    await vi.waitFor(() => {
      expect(result.data.value?.data[0]?.title).toBe('Entry 2')
    })
    type.value = 'faqs'
    await flushPromises()
    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/api/admin/cms/faqs?status=draft&page=2&pageSize=1')
    })
  })

  it('fails on an answer that is not a Strapi list', async () => {
    stubFetch(() => jsonResponse({ data: 'nope' }))
    const { result } = withQuery(() => useCmsList('faqs'))
    await vi.waitFor(() => {
      expect(result.isError.value).toBe(true)
    })
  })
})
