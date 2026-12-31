import { describe, expect, it } from 'vitest'

import { buildNewsSections } from '@/lib/export-news'

describe('buildNewsSections', () => {
  it('formats dates for Ukrainian, not for the browser default', () => {
    const publishedAt = '2026-03-05T12:00:00.000Z'
    const sections = buildNewsSections(
      {
        stockNews: {
          company: { name: 'C' },
          items: [{ title: 'T', publisher: 'P', publishedAt, url: 'https://example.com' }]
        }
      } as never,
      key => key,
      'ua'
    )

    expect(JSON.stringify(sections)).toContain(new Date(publishedAt).toLocaleDateString('uk-UA'))
  })
})
