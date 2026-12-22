import { describe, expect, it } from 'vitest'

import { STORY_MAX_STATS, adminStoryDraftRequestSchema, adminStoryDraftResponseSchema } from './adminCmsCreate.js'

const valid = { title: 'Toyota in Ukraine', slug: 'toyota-in-ukraine' }

describe('adminStoryDraftRequestSchema', () => {
  it('accepts the two required fields and trims text', () => {
    expect(adminStoryDraftRequestSchema.parse({ ...valid, title: '  Toyota in Ukraine  ' })).toEqual(valid)
  })

  it('accepts every optional field', () => {
    const body = {
      ...valid,
      summary: 'One line.',
      brandSlug: 'toyota',
      stats: [{ label: 'Registered cars', value: '12,345', unit: 'cars', note: 'All time' }]
    }
    expect(adminStoryDraftRequestSchema.parse(body)).toEqual(body)
  })

  it('rejects an unknown key (no locale, status, path or component can be chosen by the caller)', () => {
    for (const extra of [{ locale: 'en' }, { status: 'published' }, { publishedAt: 'now' }, { type: 'articles' }]) {
      expect(adminStoryDraftRequestSchema.safeParse({ ...valid, ...extra }).success).toBe(false)
    }
    expect(
      adminStoryDraftRequestSchema.safeParse({ ...valid, stats: [{ label: 'a', value: 'b', __component: 'x' }] })
        .success
    ).toBe(false)
  })

  it('enforces the Strapi limits', () => {
    const bad = [
      { ...valid, title: '' },
      { ...valid, title: 'x'.repeat(161) },
      { ...valid, slug: '' },
      { ...valid, slug: 'Has-Capitals' },
      { ...valid, slug: 'double--hyphen' },
      { ...valid, slug: '../admin' },
      { ...valid, summary: 'x'.repeat(401) },
      { ...valid, brandSlug: 'Mercedes Benz' },
      { ...valid, brandSlug: 'a'.repeat(65) },
      { ...valid, stats: [{ label: '', value: '1' }] },
      { ...valid, stats: [{ label: 'a', value: 'x'.repeat(61) }] },
      { ...valid, stats: Array.from({ length: STORY_MAX_STATS + 1 }, () => ({ label: 'a', value: '1' })) }
    ]
    for (const body of bad)
      expect(adminStoryDraftRequestSchema.safeParse(body).success, JSON.stringify(body)).toBe(false)
  })
})

describe('adminStoryDraftResponseSchema', () => {
  it('needs a document id', () => {
    expect(adminStoryDraftResponseSchema.parse({ documentId: 'abc' })).toEqual({ documentId: 'abc' })
    expect(adminStoryDraftResponseSchema.safeParse({}).success).toBe(false)
    expect(adminStoryDraftResponseSchema.safeParse({ documentId: '' }).success).toBe(false)
  })
})
