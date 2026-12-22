import { describe, expect, it } from 'vitest'

import { cmsCreateUrl, cmsEditUrl, cmsListEntrySchema, entryTitle, formatUpdated } from '@/lib/cms-entries'
import { strapiEntryFixture } from '@/test/cms'

const entry = (overrides: Record<string, unknown>) => cmsListEntrySchema.parse(strapiEntryFixture(overrides))

describe('entryTitle', () => {
  it('prefers the title, then the FAQ question, then the landing block key, then the document id', () => {
    expect(entryTitle(entry({ title: ' Hello ', question: 'Q?' }))).toBe('Hello')
    expect(entryTitle(entry({ title: null, question: 'How?' }))).toBe('How?')
    expect(entryTitle(entry({ title: '  ', question: undefined, key: 'hero' }))).toBe('hero')
    expect(entryTitle(entry({ title: undefined }))).toBe('doc-1')
  })
})

describe('cmsListEntrySchema', () => {
  it('accepts unset content fields and keeps the unknown ones out of the way', () => {
    const parsed = entry({ title: undefined, slug: null, body: [{ type: 'paragraph' }] })
    expect(parsed.slug).toBeNull()
    expect(parsed.title).toBeUndefined()
  })

  it('rejects an entry without its system fields', () => {
    expect(cmsListEntrySchema.safeParse({ title: 'x' }).success).toBe(false)
  })
})

describe('cmsEditUrl', () => {
  it('points at the Content Manager page of the document, by content type uid', () => {
    expect(cmsEditUrl('data-stories', 'abc')).toMatch(
      /\/admin\/content-manager\/collection-types\/api::data-story\.data-story\/abc$/
    )
    expect(cmsEditUrl('faqs', 'a/b')).toMatch(/api::faq\.faq\/a%2Fb$/)
  })
})

describe('cmsCreateUrl', () => {
  it('points at the empty create form of the content type', () => {
    expect(cmsCreateUrl('data-stories')).toMatch(
      /\/admin\/content-manager\/collection-types\/api::data-story\.data-story\/create$/
    )
  })
})

describe('cmsListEntrySchema brandSlug', () => {
  it('reads a brand slug, and accepts null or a missing field', () => {
    expect(entry({ brandSlug: 'bmw' }).brandSlug).toBe('bmw')
    expect(entry({ brandSlug: null }).brandSlug).toBeNull()
    expect(entry({}).brandSlug).toBeUndefined()
  })
})

describe('formatUpdated', () => {
  it('formats a date and marks anything else with a dash', () => {
    expect(formatUpdated('2026-12-22T14:05:00.000Z')).toMatch(/2026/)
    expect(formatUpdated('not a date')).toBe('-')
  })
})
