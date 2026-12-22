import { describe, expect, it } from 'vitest'

import { catalogKeys, cmsKeys } from '@/lib/query-keys'

describe('cmsKeys', () => {
  it('nests every key under the cms root so one invalidation reaches all CMS data', () => {
    const root = cmsKeys.all
    expect(cmsKeys.count('articles').slice(0, root.length)).toEqual(root)
    expect(cmsKeys.list('faqs').slice(0, root.length)).toEqual(root)
  })

  it('gives each content type its own count key', () => {
    expect(cmsKeys.count('articles')).toEqual(['cms', 'count', 'articles'])
    expect(cmsKeys.count('articles')).not.toEqual(cmsKeys.count('faqs'))
  })

  it('keys a list by type and query, so a page change is a different entry', () => {
    expect(cmsKeys.list('data-stories', { status: 'draft', page: 1 })).toEqual([
      'cms',
      'list',
      'data-stories',
      { status: 'draft', page: 1 }
    ])
    expect(cmsKeys.list('data-stories', { page: 1 })).not.toEqual(cmsKeys.list('data-stories', { page: 2 }))
  })
})

describe('story and catalog keys', () => {
  it('sit under their own roots', () => {
    expect(cmsKeys.brandSlugs()).toEqual(['cms', 'brand-slugs'])
    expect(catalogKeys.makes()).toEqual(['catalog', 'makes'])
  })
})
