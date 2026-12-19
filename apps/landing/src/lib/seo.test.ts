import { describe, expect, it } from 'vitest'

import { articleLd, breadcrumbLd, faqLd, jsonLdScript, metaDescription } from './seo.ts'

describe('jsonLdScript', () => {
  it('cannot close the script element from CMS text', () => {
    const out = jsonLdScript({ name: '</script><script>alert(1)</script>' })
    expect(out).not.toContain('</script>')
    expect(JSON.parse(out)).toEqual({ name: '</script><script>alert(1)</script>' })
  })
})

describe('JSON-LD builders', () => {
  it('builds a FAQPage with plain-text answers', () => {
    expect(faqLd([{ question: 'Q', answer: 'A' }])).toMatchObject({
      '@type': 'FAQPage',
      mainEntity: [{ '@type': 'Question', name: 'Q', acceptedAnswer: { text: 'A' } }]
    })
  })

  it('numbers breadcrumbs from 1', () => {
    const ld = breadcrumbLd([
      { name: 'Home', url: 'https://x/' },
      { name: 'Stories', url: 'https://x/stories/' }
    ]) as { itemListElement: { position: number }[] }
    expect(ld.itemListElement.map(i => i.position)).toEqual([1, 2])
  })

  it('leaves out the image and description of an article that has none', () => {
    const ld = articleLd({
      url: 'https://x/a/',
      headline: 'H',
      published: '2026-12-01',
      modified: '2026-12-02',
      locale: 'ru',
      publisher: 'Cars UA',
      site: 'https://x'
    })
    expect(ld).not.toHaveProperty('image')
    expect(ld).not.toHaveProperty('description')
    expect(ld).toMatchObject({ inLanguage: 'ru-UA', datePublished: '2026-12-01' })
  })
})

describe('metaDescription', () => {
  it('keeps a short text and cuts a long one at a word boundary', () => {
    expect(metaDescription('  short   text ')).toBe('short text')
    const long = 'word '.repeat(80)
    const cut = metaDescription(long)
    expect(cut.length).toBeLessThanOrEqual(160)
    expect(cut.endsWith('…')).toBe(true)
    expect(cut).not.toMatch(/wor…$/)
  })
})
