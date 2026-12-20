import { z } from 'zod'

/** Strapi 5 "Blocks" rich text (JSON), validated at the boundary and rendered to escaped HTML at build time. */

export type TextNode = {
  type: 'text'
  text: string
  bold?: boolean | undefined
  italic?: boolean | undefined
  underline?: boolean | undefined
  strikethrough?: boolean | undefined
  code?: boolean | undefined
}
export type LinkNode = { type: 'link'; url: string; children: InlineNode[] }
export type InlineNode = TextNode | LinkNode

/** One resized copy Strapi generated for an upload (`small` 500 w, `medium`, `large` 1000 w, `thumbnail`). */
export type MediaFormat = {
  url: string
  width?: number | null | undefined
  height?: number | null | undefined
}

export type MediaRef = {
  url: string
  alternativeText?: string | null | undefined
  width?: number | null | undefined
  height?: number | null | undefined
  mime?: string | null | undefined
  /** Missing for small uploads and for SVG. */
  formats?: Record<string, MediaFormat> | null | undefined
}

export type ListItemNode = { type: 'list-item'; children: (InlineNode | ListNode)[] }
export type ListNode = { type: 'list'; format: 'ordered' | 'unordered'; children: ListItemNode[] }
export type BlockNode =
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'quote'; children: InlineNode[] }
  | { type: 'code'; children: InlineNode[] }
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[] }
  | ListNode
  | { type: 'image'; image: MediaRef }

const textNodeSchema: z.ZodType<TextNode> = z.object({
  type: z.literal('text'),
  text: z.string(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  strikethrough: z.boolean().optional(),
  code: z.boolean().optional()
})

const inlineNodeSchema: z.ZodType<InlineNode> = z.lazy(() =>
  z.union([textNodeSchema, z.object({ type: z.literal('link'), url: z.string(), children: z.array(inlineNodeSchema) })])
)

const mediaFormatSchema: z.ZodType<MediaFormat> = z.object({
  url: z.string(),
  width: z.number().nullish(),
  height: z.number().nullish()
})

export const mediaRefSchema: z.ZodType<MediaRef> = z.object({
  url: z.string(),
  alternativeText: z.string().nullish(),
  width: z.number().nullish(),
  height: z.number().nullish(),
  mime: z.string().nullish(),
  formats: z.record(z.string(), mediaFormatSchema).nullish()
})

const listNodeSchema: z.ZodType<ListNode> = z.lazy(() =>
  z.object({
    type: z.literal('list'),
    format: z.enum(['ordered', 'unordered']),
    children: z.array(
      z.object({
        type: z.literal('list-item'),
        children: z.array(z.union([inlineNodeSchema, listNodeSchema]))
      })
    )
  })
)

export const blockNodeSchema: z.ZodType<BlockNode> = z.union([
  z.object({ type: z.literal('paragraph'), children: z.array(inlineNodeSchema) }),
  z.object({ type: z.literal('quote'), children: z.array(inlineNodeSchema) }),
  z.object({ type: z.literal('code'), children: z.array(inlineNodeSchema) }),
  z.object({
    type: z.literal('heading'),
    level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
    children: z.array(inlineNodeSchema)
  }),
  listNodeSchema,
  z.object({ type: z.literal('image'), image: mediaRefSchema })
])

export const blocksSchema = z.array(blockNodeSchema)

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, ch => ESCAPES[ch] ?? ch)
}

/**
 * A site-relative path always ends in `/`: every landing page is a directory (`trailingSlash: 'always'`), and an editor
 * writes `/en/articles/x`. The query and the fragment stay where they are.
 */
export function withTrailingSlash(path: string): string {
  const [head = '', ...rest] = path.split(/(?=[?#])/)
  const tail = rest.join('')
  const last = head.slice(head.lastIndexOf('/') + 1)
  return head.endsWith('/') || last.includes('.') ? path : `${head}/${tail}`
}

/** Only web links, mail links and site-relative paths: a `javascript:` or `data:` url from the CMS renders as plain text. */
export function safeUrl(url: string): string | null {
  const v = url.trim()
  if (/^https?:\/\//i.test(v) || /^mailto:/i.test(v)) return v
  if (v.startsWith('/') && !v.startsWith('//')) return withTrailingSlash(v)
  return null
}

function renderText(node: TextNode): string {
  let html = escapeHtml(node.text)
  if (node.code) html = `<code>${html}</code>`
  if (node.bold) html = `<strong>${html}</strong>`
  if (node.italic) html = `<em>${html}</em>`
  if (node.underline) html = `<u>${html}</u>`
  if (node.strikethrough) html = `<s>${html}</s>`
  return html
}

function renderInline(nodes: readonly InlineNode[]): string {
  return nodes
    .map(node => {
      if (node.type === 'text') return renderText(node)
      const inner = renderInline(node.children)
      const href = safeUrl(node.url)
      return href ? `<a href="${escapeHtml(href)}" rel="noopener">${inner}</a>` : inner
    })
    .join('')
}

function renderList(list: ListNode): string {
  const tag = list.format === 'ordered' ? 'ol' : 'ul'
  const items = list.children
    .map(item => {
      const inner = item.children
        .map(child => (child.type === 'list' ? renderList(child) : renderInline([child])))
        .join('')
      return `<li>${inner}</li>`
    })
    .join('')
  return `<${tag}>${items}</${tag}>`
}

/** `mediaUrl` turns a CMS media url (relative for the local provider) into an absolute one. */
export function blocksToHtml(nodes: readonly BlockNode[], mediaUrl: (url: string) => string = u => u): string {
  return nodes
    .map(node => {
      switch (node.type) {
        case 'paragraph':
          return `<p>${renderInline(node.children)}</p>`
        case 'heading':
          return `<h${node.level}>${renderInline(node.children)}</h${node.level}>`
        case 'quote':
          return `<blockquote>${renderInline(node.children)}</blockquote>`
        case 'code':
          return `<pre><code>${renderInline(node.children)}</code></pre>`
        case 'list':
          return renderList(node)
        case 'image': {
          const { image } = node
          const size = image.width && image.height ? ` width="${image.width}" height="${image.height}"` : ''
          return `<img src="${escapeHtml(mediaUrl(image.url))}" alt="${escapeHtml(image.alternativeText ?? '')}"${size} loading="lazy" decoding="async">`
        }
      }
    })
    .join('')
}

/** Plain text of a rich text (meta descriptions, JSON-LD `acceptedAnswer`), whitespace collapsed. */
export function blocksToText(nodes: readonly BlockNode[]): string {
  const inline = (list: readonly InlineNode[]): string =>
    list.map(n => (n.type === 'text' ? n.text : inline(n.children))).join('')
  const walk = (node: BlockNode): string => {
    if (node.type === 'image') return ''
    if (node.type === 'list') {
      return node.children
        .map(item => item.children.map(c => (c.type === 'list' ? walk(c) : inline([c]))).join(' '))
        .join(' ')
    }
    return inline(node.children)
  }
  return nodes.map(walk).join(' ').replace(/\s+/g, ' ').trim()
}
