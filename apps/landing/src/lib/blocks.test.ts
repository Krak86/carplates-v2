import { describe, expect, it } from 'vitest'

import { blocksSchema, blocksToHtml, blocksToText, escapeHtml, safeUrl } from './blocks.ts'

describe('blocksToHtml', () => {
  it('escapes text and renders modifiers', () => {
    const nodes = blocksSchema.parse([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: '<script>alert(1)</script> & ' },
          { type: 'text', text: 'bold', bold: true, italic: true }
        ]
      }
    ])
    expect(blocksToHtml(nodes)).toBe(
      '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; <em><strong>bold</strong></em></p>'
    )
  })

  it('renders headings, nested lists and quotes', () => {
    const nodes = blocksSchema.parse([
      { type: 'heading', level: 2, children: [{ type: 'text', text: 'Title' }] },
      {
        type: 'list',
        format: 'unordered',
        children: [
          {
            type: 'list-item',
            children: [
              { type: 'text', text: 'one' },
              {
                type: 'list',
                format: 'ordered',
                children: [{ type: 'list-item', children: [{ type: 'text', text: 'nested' }] }]
              }
            ]
          }
        ]
      },
      { type: 'quote', children: [{ type: 'text', text: 'q' }] }
    ])
    expect(blocksToHtml(nodes)).toBe(
      '<h2>Title</h2><ul><li>one<ol><li>nested</li></ol></li></ul><blockquote>q</blockquote>'
    )
  })

  it('drops unsafe link targets but keeps the text', () => {
    const nodes = blocksSchema.parse([
      {
        type: 'paragraph',
        children: [
          { type: 'link', url: 'javascript:alert(1)', children: [{ type: 'text', text: 'bad' }] },
          { type: 'link', url: 'https://carsua.app/stats?a=1&b="2"', children: [{ type: 'text', text: 'ok' }] },
          { type: 'link', url: '//evil.example', children: [{ type: 'text', text: 'proto-relative' }] }
        ]
      }
    ])
    expect(blocksToHtml(nodes)).toBe(
      '<p>bad<a href="https://carsua.app/stats?a=1&amp;b=&quot;2&quot;" rel="noopener">ok</a>proto-relative</p>'
    )
  })

  it('renders an image through the media url mapper', () => {
    const nodes = blocksSchema.parse([
      { type: 'image', image: { url: '/uploads/a.jpg', alternativeText: 'A "car"', width: 800, height: 600 } }
    ])
    expect(blocksToHtml(nodes, u => `https://media.carsua.app${u}`)).toBe(
      '<img src="https://media.carsua.app/uploads/a.jpg" alt="A &quot;car&quot;" width="800" height="600" loading="lazy" decoding="async">'
    )
  })

  it('rejects a malformed rich text at the boundary', () => {
    expect(blocksSchema.safeParse([{ type: 'paragraph', children: 'nope' }]).success).toBe(false)
    expect(blocksSchema.safeParse([{ type: 'table', children: [] }]).success).toBe(false)
  })
})

describe('blocksToText', () => {
  it('flattens blocks to one line of plain text', () => {
    const nodes = blocksSchema.parse([
      { type: 'heading', level: 1, children: [{ type: 'text', text: 'Hello' }] },
      {
        type: 'list',
        format: 'unordered',
        children: [{ type: 'list-item', children: [{ type: 'text', text: 'a' }] }]
      },
      { type: 'paragraph', children: [{ type: 'link', url: '/x', children: [{ type: 'text', text: 'link\ntext' }] }] }
    ])
    expect(blocksToText(nodes)).toBe('Hello a link text')
  })
})

describe('helpers', () => {
  it('escapes the five html characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
  })
  it('accepts only http(s), mailto and site-relative urls', () => {
    expect(safeUrl('https://a.b')).toBe('https://a.b')
    expect(safeUrl('/stories/x/')).toBe('/stories/x/')
    expect(safeUrl('mailto:a@b.c')).toBe('mailto:a@b.c')
    expect(safeUrl('data:text/html,x')).toBeNull()
    expect(safeUrl('//x.y')).toBeNull()
  })
})
