import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchStoryBrandSlugs, useStoryBrandSlugs } from '@/composables/useStoryBrandSlugs'
import { strapiEntryFixture, stubFetch } from '@/test/cms'
import { withQuery } from '@/test/query'
import { jsonResponse } from '@/test/session'

afterEach(() => {
  vi.unstubAllGlobals()
})

const body = (entries: Record<string, unknown>[], pageCount = 1, page = 1) => ({
  data: entries.map(e => strapiEntryFixture(e)),
  meta: { pagination: { page, pageSize: 100, pageCount, total: entries.length } }
})

describe('fetchStoryBrandSlugs', () => {
  it('unions the drafts and the published copies over every page, trimmed, without duplicates or empty brands', async () => {
    stubFetch(url => {
      const params = new URL(url, 'http://localhost').searchParams
      const status = params.get('status')
      const page = params.get('page')
      if (status === 'draft' && page === '1')
        return jsonResponse(body([{ brandSlug: 'bmw' }, { brandSlug: null }], 2, 1))
      if (status === 'draft') return jsonResponse(body([{ brandSlug: ' audi ' }, { brandSlug: '  ' }], 2, 2))
      return jsonResponse(body([{ brandSlug: 'bmw' }, { brandSlug: 'kia' }, { title: 'no brand field' }]))
    })
    const slugs = await fetchStoryBrandSlugs()
    expect(slugs.toSorted()).toEqual(['audi', 'bmw', 'kia'])
  })
})

describe('useStoryBrandSlugs', () => {
  it('exposes the slugs once loaded', async () => {
    stubFetch(() => jsonResponse(body([{ brandSlug: 'skoda' }])))
    const { result } = withQuery(() => useStoryBrandSlugs())
    await vi.waitFor(() => {
      expect(result.data.value).toEqual(['skoda'])
    })
  })
})
