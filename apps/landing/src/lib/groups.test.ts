import { describe, expect, it } from 'vitest'

import {
  newestFirst,
  orderedFaqs,
  pathInAllLocales,
  pathsByDocument,
  splitLandingBlocks,
  storySegments
} from './groups.ts'

describe('pathsByDocument', () => {
  it('groups the locales of one document with their own slugs', () => {
    const map = pathsByDocument(
      [
        { documentId: 'a', locale: 'uk', slug: 'volkswagen' },
        { documentId: 'a', locale: 'ru', slug: 'folksvagen' },
        { documentId: 'b', locale: 'en', slug: 'solo' }
      ],
      'stories'
    )
    expect(map.get('a')).toEqual({ uk: '/stories/volkswagen/', ru: '/ru/stories/folksvagen/' })
    expect(map.get('b')).toEqual({ en: '/en/stories/solo/' })
  })

  it('builds a path for every locale', () => {
    expect(pathInAllLocales('brands/bmw')).toEqual({ uk: '/brands/bmw/', ru: '/ru/brands/bmw/', en: '/en/brands/bmw/' })
  })
})

describe('ordering', () => {
  it('sorts newest first', () => {
    const items = [{ at: '2026-01-01' }, { at: '2026-03-01' }, { at: '2026-02-01' }]
    expect(newestFirst(items, i => i.at).map(i => i.at)).toEqual(['2026-03-01', '2026-02-01', '2026-01-01'])
  })

  it('splits the hero landing block from the sections and orders by `order`', () => {
    const { hero, sections } = splitLandingBlocks([
      { key: 'how', order: 2 },
      { key: 'hero', order: 0 },
      { key: 'why', order: 1 },
      { key: 'last', order: null }
    ])
    expect(hero?.key).toBe('hero')
    expect(sections.map(s => s.key)).toEqual(['last', 'why', 'how'])
    expect(splitLandingBlocks([{ key: 'x' }]).hero).toBeUndefined()
  })

  it('orders the FAQ by order, then question', () => {
    expect(
      orderedFaqs([
        { question: 'B', order: 1 },
        { question: 'A', order: 1 },
        { question: 'Z', order: 0 }
      ]).map(f => f.question)
    ).toEqual(['Z', 'A', 'B'])
  })
})

describe('storySegments', () => {
  it('groups consecutive stat blocks into one grid', () => {
    const text = { __component: 'blocks.rich-text' as const, body: [] }
    const stat = (label: string) => ({ __component: 'blocks.stat' as const, label, value: '1' })
    const segments = storySegments([text, stat('a'), stat('b'), text, stat('c')])
    expect(segments.map(s => s.kind)).toEqual(['text', 'stats', 'text', 'stats'])
    expect(segments[1]).toMatchObject({ items: [{ label: 'a' }, { label: 'b' }] })
  })

  it('returns nothing for an empty zone', () => {
    expect(storySegments(null)).toEqual([])
    expect(storySegments(undefined)).toEqual([])
  })
})
