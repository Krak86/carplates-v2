import { describe, expect, it } from 'vitest'

import {
  absoluteMediaUrl,
  DEFAULT_PREVIEW_LOCALE,
  documentIdSchema,
  draftEnablePath,
  draftParamsSchema,
  listEnvelopeSchema,
  localeSchema,
  oneEnvelopeSchema,
  previewPath,
  safeHref,
  storyRowSchema,
  storyState
} from '@/lib/stories'

const entry = {
  id: 7,
  documentId: 'abc123def456',
  title: 'Toyota in Kyiv',
  slug: 'toyota-in-kyiv',
  locale: 'uk',
  updatedAt: '2026-12-22T10:00:00.000Z',
  publishedAt: null
}

describe('localeSchema', () => {
  it('accepts a CMS locale and falls back to the default for anything else', () => {
    expect(localeSchema.parse('ru')).toBe('ru')
    expect(localeSchema.parse('de')).toBe(DEFAULT_PREVIEW_LOCALE)
    expect(localeSchema.parse(undefined)).toBe(DEFAULT_PREVIEW_LOCALE)
    expect(localeSchema.parse(['en', 'ru'])).toBe(DEFAULT_PREVIEW_LOCALE)
  })
})

describe('documentIdSchema / draftParamsSchema', () => {
  it('keeps anything that is not a short alphanumeric id out of a request path', () => {
    expect(documentIdSchema.safeParse('abc123def456').success).toBe(true)
    for (const bad of ['', '../admin', 'a/b', 'a b', 'a?x=1', 'x'.repeat(65)]) {
      expect(documentIdSchema.safeParse(bad).success).toBe(false)
    }
  })

  it('requires both the id and a known locale (no default: the handler never guesses)', () => {
    expect(draftParamsSchema.safeParse({ documentId: 'abc', locale: 'en' }).success).toBe(true)
    expect(draftParamsSchema.safeParse({ documentId: 'abc' }).success).toBe(false)
    expect(draftParamsSchema.safeParse({ documentId: 'abc', locale: 'de' }).success).toBe(false)
    expect(draftParamsSchema.safeParse({ locale: 'en' }).success).toBe(false)
  })
})

describe('paths', () => {
  it('builds the in-app paths from the id and locale', () => {
    expect(previewPath('abc', 'ru')).toBe('/preview/abc?locale=ru')
    expect(draftEnablePath('abc', 'en')).toBe('/api/draft?documentId=abc&locale=en')
  })
})

describe('storyState', () => {
  it('is new without a published copy, changed after a later save, published otherwise', () => {
    expect(storyState('2026-12-22T10:00:00.000Z', undefined)).toBe('new')
    expect(storyState('2026-12-22T10:05:00.000Z', '2026-12-22T10:00:00.000Z')).toBe('changed')
    expect(storyState('2026-12-22T10:00:00.400Z', '2026-12-22T10:00:00.000Z')).toBe('published')
    expect(storyState('2026-12-22T10:00:00.000Z', '2026-12-22T10:00:00.000Z')).toBe('published')
  })

  it('treats an unreadable timestamp as published rather than raising a false "changed"', () => {
    expect(storyState('not a date', '2026-12-22T10:00:00.000Z')).toBe('published')
  })
})

describe('safeHref', () => {
  it('allows web and mail links only', () => {
    expect(safeHref(' https://carsua.app/x ')).toBe('https://carsua.app/x')
    expect(safeHref('mailto:a@b.c')).toBe('mailto:a@b.c')
    expect(safeHref('javascript:alert(1)')).toBeNull()
    expect(safeHref('data:text/html,x')).toBeNull()
    expect(safeHref('/relative')).toBeNull()
  })
})

describe('absoluteMediaUrl', () => {
  it('resolves a CMS path on the CMS origin and keeps an absolute https url', () => {
    expect(absoluteMediaUrl('https://cms.carsua.app', '/uploads/a.png')).toBe('https://cms.carsua.app/uploads/a.png')
    expect(absoluteMediaUrl('https://cms.carsua.app', 'https://media.carsua.app/a.png')).toBe(
      'https://media.carsua.app/a.png'
    )
  })

  it('returns an empty string for a non-http scheme', () => {
    expect(absoluteMediaUrl('https://cms.carsua.app', 'javascript:alert(1)')).toBe('')
  })
})

describe('story schemas', () => {
  it('parses a list row and ignores Strapi columns it did not ask for', () => {
    const row = storyRowSchema.parse(entry)
    expect(row.title).toBe('Toyota in Kyiv')
    expect(row).not.toHaveProperty('id')
  })

  it('parses a draft with rich text, a stat and a cover', () => {
    const { data } = oneEnvelopeSchema.parse({
      data: {
        ...entry,
        summary: 'Short',
        blocks: [
          {
            __component: 'blocks.rich-text',
            id: 1,
            body: [{ type: 'paragraph', children: [{ type: 'text', text: 'Hi' }] }]
          },
          { __component: 'blocks.stat', id: 2, label: 'Plates', value: '1 200', unit: null, note: null }
        ],
        cover: { url: '/uploads/c.png', alternativeText: null }
      }
    })
    expect(data.blocks).toHaveLength(2)
    expect(data.blocks?.[1]).toMatchObject({ __component: 'blocks.stat', label: 'Plates' })
  })

  it('turns a component the console does not know into an "unsupported" placeholder', () => {
    const { data } = oneEnvelopeSchema.parse({
      data: { ...entry, blocks: [{ __component: 'blocks.video', id: 3, url: 'https://x' }] }
    })
    expect(data.blocks?.[0]).toEqual({ __component: 'unsupported', name: 'blocks.video' })
  })

  it('rejects a malformed known component instead of hiding it as unsupported', () => {
    const bad = { data: { ...entry, blocks: [{ __component: 'blocks.stat', label: 'x' }] } }
    expect(oneEnvelopeSchema.safeParse(bad).success).toBe(false)
  })

  it('rejects an entry without a documentId', () => {
    const { documentId: _drop, ...rest } = entry
    expect(oneEnvelopeSchema.safeParse({ data: rest }).success).toBe(false)
  })

  it('wraps a list with its total', () => {
    const parsed = listEnvelopeSchema(storyRowSchema).parse({ data: [entry], meta: { pagination: { total: 3 } } })
    expect(parsed.data).toHaveLength(1)
    expect(parsed.meta.pagination.total).toBe(3)
  })
})
