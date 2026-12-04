import { describe, expect, it } from 'vitest'
import { CHARS_PER_TOKEN, chunkMarkdown, estimateTokens } from './ai-chunk.js'

const small = { maxTokens: 40, overlapTokens: 5 } // 120 chars per chunk, 15 overlap

describe('chunkMarkdown', () => {
  it('returns nothing for empty or whitespace input', () => {
    expect(chunkMarkdown('')).toEqual([])
    expect(chunkMarkdown('  \n\n ')).toEqual([])
  })

  it('keeps a short document as one chunk without a heading', () => {
    expect(chunkMarkdown('Just a line.')).toEqual([{ heading: '', content: 'Just a line.' }])
  })

  it('splits on headings and prefixes each chunk with its heading path', () => {
    const md = '# Plates\n\nIntro.\n\n## Format\n\nTwo letters.\n\n### Legacy\n\nDigits first.\n\n## Colours\n\nWhite.'
    const out = chunkMarkdown(md)
    expect(out.map(c => c.heading)).toEqual([
      'Plates',
      'Plates / Format',
      'Plates / Format / Legacy',
      'Plates / Colours'
    ])
    expect(out[1]!.content).toBe('Plates / Format\n\nTwo letters.')
  })

  it('skips a heading that has no body of its own', () => {
    const out = chunkMarkdown('# A\n\n## B\n\nText.')
    expect(out).toHaveLength(1)
    expect(out[0]!.heading).toBe('A / B')
  })

  it('starts a section at a law article line, in all three languages', () => {
    const md =
      '# Law\n\nПреамбула.\n\nСтаття 1. Терміни\n\nТекст один.\n\nСтаття 2\n\nТекст два.\n\nArticle 3.\n\nText three.'
    const out = chunkMarkdown(md)
    expect(out.map(c => c.heading)).toEqual(['Law', 'Law / Стаття 1. Терміни', 'Law / Стаття 2', 'Law / Article 3.'])
  })

  it('does not treat a long sentence that starts with "Article 5" as a heading', () => {
    const line = `Article 5 ${'of the law says something long. '.repeat(6)}`
    expect(chunkMarkdown(`# T\n\n${line}`)).toHaveLength(1)
  })

  it('splits an oversized section into chunks within the size budget', () => {
    const para = (n: number): string => `Paragraph ${n}: ${'word '.repeat(12).trim()}.`
    const md = `# Big\n\n${[1, 2, 3, 4, 5, 6].map(para).join('\n\n')}`
    const out = chunkMarkdown(md, small)
    expect(out.length).toBeGreaterThan(2)
    for (const c of out) {
      expect(c.content.length).toBeLessThanOrEqual(small.maxTokens * CHARS_PER_TOKEN)
      expect(c.content.startsWith('Big\n\n')).toBe(true)
    }
  })

  it('repeats the tail of the previous chunk as overlap', () => {
    const md = `# Big\n\n${Array.from({ length: 8 }, (_, i) => `Sentence number ${i} ends here`).join('. ')}.`
    const out = chunkMarkdown(md, small)
    expect(out.length).toBeGreaterThan(1)
    const firstBody = out[0]!.content.slice('Big\n\n'.length)
    const lastWordsOfFirst = firstBody.split(/\s+/).slice(-2).join(' ')
    expect(out[1]!.content).toContain(lastWordsOfFirst)
  })

  it('hard-splits a single oversized unbroken token and never loops', () => {
    const out = chunkMarkdown('x'.repeat(1000), small)
    expect(out.length).toBeGreaterThan(5)
    expect(out.every(c => c.content.length <= small.maxTokens * CHARS_PER_TOKEN)).toBe(true)
  })

  it('splits Cyrillic text the same way', () => {
    const md = `## Регіони\n\n${Array.from({ length: 10 }, (_, i) => `Київ ${i}: АА, КА, ТТ, КК.`).join('\n')}`
    const out = chunkMarkdown(md, small)
    expect(out.length).toBeGreaterThan(1)
    expect(out.every(c => c.heading === 'Регіони')).toBe(true)
  })

  it('handles CRLF line endings', () => {
    expect(chunkMarkdown('# A\r\n\r\nText.\r\n')).toEqual([{ heading: 'A', content: 'A\n\nText.' }])
  })

  it('rejects an overlap that is not small against the chunk size', () => {
    expect(() => chunkMarkdown('text', { maxTokens: 10, overlapTokens: 6 })).toThrow(/overlap/)
  })

  it('estimates tokens conservatively from characters', () => {
    expect(estimateTokens('abc')).toBe(1)
    expect(estimateTokens('abcd')).toBe(2)
  })
})
