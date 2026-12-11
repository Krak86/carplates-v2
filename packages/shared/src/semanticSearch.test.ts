import { describe, expect, it } from 'vitest'

import {
  isSemanticMiss,
  isWithinCutoff,
  maskIdentifiers,
  normalizeMissQuery,
  SEMANTIC_MAX_QUERY_LENGTH,
  semanticSearchQuerySchema,
  snippetOf
} from './semanticSearch.js'

describe('semanticSearchQuerySchema', () => {
  it('collapses whitespace and applies the defaults', () => {
    const q = semanticSearchQuerySchema.parse({ q: '  brake   recall  Golf ', lang: 'en' })
    expect(q).toEqual({ q: 'brake recall Golf', lang: 'en', limit: 8 })
  })

  it('rejects a short or long query, an unknown language, source or limit', () => {
    expect(semanticSearchQuerySchema.safeParse({ q: ' a ', lang: 'ua' }).success).toBe(false)
    expect(
      semanticSearchQuerySchema.safeParse({ q: 'x'.repeat(SEMANTIC_MAX_QUERY_LENGTH + 1), lang: 'ua' }).success
    ).toBe(false)
    expect(semanticSearchQuerySchema.safeParse({ q: 'golf', lang: 'de' }).success).toBe(false)
    expect(semanticSearchQuerySchema.safeParse({ q: 'golf', lang: 'ru', source: 'news' }).success).toBe(false)
    expect(semanticSearchQuerySchema.safeParse({ q: 'golf', lang: 'ru', limit: '99' }).success).toBe(false)
    expect(semanticSearchQuerySchema.parse({ q: 'golf', lang: 'ru', source: 'recall', limit: '3' }).limit).toBe(3)
  })
})

describe('semanticSearchQuerySchema forModel', () => {
  const base = { q: 'airbag', lang: 'en' as const }

  it('accepts a <make>/<model> slug with source=recall', () => {
    const q = semanticSearchQuerySchema.parse({ ...base, source: 'recall', forModel: 'volkswagen/golf' })
    expect(q.forModel).toBe('volkswagen/golf')
  })

  it('rejects forModel without source=recall or with another source', () => {
    expect(semanticSearchQuerySchema.safeParse({ ...base, forModel: 'volkswagen/golf' }).success).toBe(false)
    expect(
      semanticSearchQuerySchema.safeParse({ ...base, source: 'catalog', forModel: 'volkswagen/golf' }).success
    ).toBe(false)
  })

  it('rejects anything that is not a make/model slug', () => {
    for (const forModel of ['golf', 'VW/Golf', 'a/b/c', '/golf', "x/y'; drop", '']) {
      expect(semanticSearchQuerySchema.safeParse({ ...base, source: 'recall', forModel }).success).toBe(false)
    }
  })
})

describe('maskIdentifiers / normalizeMissQuery', () => {
  it('masks plates (also with spaces, Latin or Cyrillic) and VINs', () => {
    expect(maskIdentifiers('чий номер AA 1234 BB')).toBe('чий номер ***')
    expect(maskIdentifiers('чий номер АА1234ВВ?')).toBe('чий номер ***?')
    expect(maskIdentifiers('що відомо про номер aa1234bb?')).toBe('що відомо про номер ***?')
    expect(maskIdentifiers('vin (WVWZZZ1JZXW000001), recall')).toBe('vin (***), recall')
    expect(maskIdentifiers('vin WVWZZZ1JZXW000001 recall')).toBe('vin *** recall')
    expect(maskIdentifiers('1234 КИА')).toBe('***')
  })

  it('masks a long letters+digits token but keeps model names', () => {
    expect(maskIdentifiers('abc12345xyz')).toBe('***')
    expect(maskIdentifiers('volkswagen golf 7 tdi 2019')).toBe('volkswagen golf 7 tdi 2019')
    expect(maskIdentifiers('audi a4 b9')).toBe('audi a4 b9')
  })

  it('folds case and whitespace', () => {
    expect(normalizeMissQuery('  Brake   RECALL ')).toBe('brake recall')
  })
})

describe('snippetOf', () => {
  it('keeps short text and cuts long text at a word', () => {
    expect(snippetOf('a  b\nc')).toBe('a b c')
    const out = snippetOf('word '.repeat(100), 22)
    expect(out).toBe('word word word word...')
  })
})

describe('per-source miss cutoff', () => {
  it('is inclusive and differs by source', () => {
    expect(isWithinCutoff('help', 0.195)).toBe(true)
    expect(isWithinCutoff('help', 0.1951)).toBe(false)
    expect(isWithinCutoff('catalog', 0.17)).toBe(false)
    expect(isWithinCutoff('recall', 0.15)).toBe(true)
  })

  it('is a miss only when no candidate passes its own cutoff', () => {
    expect(isSemanticMiss([])).toBe(true)
    expect(isSemanticMiss([{ source: 'catalog', distance: 0.17 }])).toBe(true)
    expect(
      isSemanticMiss([
        { source: 'catalog', distance: 0.17 },
        { source: 'help', distance: 0.19 }
      ])
    ).toBe(false)
  })
})
