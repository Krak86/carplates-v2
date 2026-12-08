import { SEMANTIC_LANGS } from '@carplates/shared'
import { describe, expect, it } from 'vitest'

import { judge, rankDocs, summarize, type GoldenChunk } from './ai-golden-eval.js'
import { GOLDEN, GOLDEN_TOP, sourceOfPrefix } from './ai-golden-set.js'

const help = (docId: string, distance: number): GoldenChunk => ({ docId, source: 'help', distance })
const catalog = (docId: string, distance: number): GoldenChunk => ({ docId, source: 'catalog', distance })

describe('golden set', () => {
  it('is large enough, unique per language and covers every language and the miss case', () => {
    expect(GOLDEN.length).toBeGreaterThanOrEqual(30)
    expect(new Set(GOLDEN.map(g => `${g.lang}:${g.q}`)).size).toBe(GOLDEN.length)
    for (const lang of SEMANTIC_LANGS) expect(GOLDEN.some(g => g.lang === lang)).toBe(true)
    expect(GOLDEN.some(g => g.expect === 'miss')).toBe(true)
  })

  it('maps an expected prefix to its source', () => {
    expect(sourceOfPrefix('help/search')).toBe('help')
    expect(sourceOfPrefix('recall/')).toBe('recall')
    expect(sourceOfPrefix('catalog/vw')).toBe('catalog')
  })
})

describe('judge / summarize', () => {
  const want = { q: 'how do I check a VIN', lang: 'en', expect: ['help/search'] } as const

  it('ranks one doc per hit with the help bonus', () => {
    expect(rankDocs([catalog('catalog/a', 0.19), help('help/x', 0.2), help('help/x', 0.21)])).toEqual([
      'help/x',
      'catalog/a'
    ])
  })

  it('passes a found, non-miss answer and fails a miss or an absent doc', () => {
    expect(judge(want, [help('help/search', 0.1)]).ok).toBe(true)
    expect(judge(want, [help('help/search', 0.3)]).ok).toBe(false)
    expect(judge(want, [help('help/about', 0.1)]).ok).toBe(false)
  })

  it('passes an off-topic query only when the search says miss', () => {
    const off = { q: 'pizza', lang: 'en', expect: 'miss' } as const
    expect(judge(off, [help('help/about', 0.22)]).ok).toBe(true)
    expect(judge(off, [help('help/about', 0.15)]).ok).toBe(false)
  })

  it('collects the distance bands per source and keeps known failures apart', () => {
    const off = { q: 'pizza', lang: 'en', expect: 'miss' } as const
    const known = { q: 'zzzz', lang: 'en', expect: 'miss', known: 'slips through' } as const
    const s = summarize([
      judge(want, [help('help/search', 0.12)]),
      judge(off, [help('help/about', 0.22), catalog('catalog/a', 0.2)]),
      judge(known, [catalog('catalog/a', 0.1)])
    ])
    expect(s.positiveMax.help).toBe(0.12)
    expect(s.negativeMin.help).toBe(0.22)
    expect(s.negativeMin.catalog).toBe(0.2)
    expect(s.failed).toHaveLength(0)
    expect(s.known).toHaveLength(1)
    expect(s.passed).toBe(2)
  })

  it('uses a top size the home page shows', () => {
    expect(GOLDEN_TOP).toBe(3)
  })
})
