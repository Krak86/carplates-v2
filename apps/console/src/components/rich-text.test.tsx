import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { RichText } from '@/components/rich-text'
import type { BlockNode } from '@/lib/stories'

const mediaUrl = (url: string) => `https://cms.example.test${url}`
const render = (nodes: BlockNode[]) => renderToStaticMarkup(<RichText nodes={nodes} mediaUrl={mediaUrl} />)

describe('RichText', () => {
  it('escapes text from the CMS', () => {
    const html = render([{ type: 'paragraph', children: [{ type: 'text', text: '<script>alert(1)</script> & "x"' }] }])
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('&amp;')
  })

  it('applies the text modifiers', () => {
    const html = render([{ type: 'paragraph', children: [{ type: 'text', text: 'hi', bold: true, italic: true }] }])
    expect(html).toContain('<em><strong>hi</strong></em>')
  })

  it('links only web and mail urls; anything else is plain text', () => {
    const html = render([
      {
        type: 'paragraph',
        children: [
          { type: 'link', url: 'https://carsua.app', children: [{ type: 'text', text: 'ok' }] },
          { type: 'link', url: 'javascript:alert(1)', children: [{ type: 'text', text: 'bad' }] }
        ]
      }
    ])
    expect(html).toContain('href="https://carsua.app"')
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).not.toContain('javascript:')
    expect(html).toContain('bad')
  })

  it('renders headings, nested lists, quotes and code', () => {
    const html = render([
      { type: 'heading', level: 3, children: [{ type: 'text', text: 'Title' }] },
      {
        type: 'list',
        format: 'ordered',
        children: [
          {
            type: 'list-item',
            children: [
              { type: 'text', text: 'one' },
              {
                type: 'list',
                format: 'unordered',
                children: [{ type: 'list-item', children: [{ type: 'text', text: 'nested' }] }]
              }
            ]
          }
        ]
      },
      { type: 'quote', children: [{ type: 'text', text: 'q' }] },
      { type: 'code', children: [{ type: 'text', text: 'x = 1' }] }
    ])
    expect(html).toContain('<h3 ')
    expect(html).toMatch(/<ol [^>]*><li>one<ul [^>]*><li>nested<\/li><\/ul><\/li><\/ol>/)
    expect(html).toContain('<blockquote')
    expect(html).toContain('<pre')
  })

  it('resolves an image through mediaUrl and drops one whose url is unusable', () => {
    const ok = render([{ type: 'image', image: { url: '/uploads/a.png', alternativeText: 'A car' } }])
    expect(ok).toContain('src="https://cms.example.test/uploads/a.png"')
    expect(ok).toContain('alt="A car"')
    const dropped = renderToStaticMarkup(
      <RichText nodes={[{ type: 'image', image: { url: 'javascript:x' } }]} mediaUrl={() => ''} />
    )
    expect(dropped).not.toContain('<img')
  })
})
