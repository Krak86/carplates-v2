import { z } from 'zod'

/**
 * Data stories as the console previews them: the shape of a Strapi 5 REST entry of `apps/cms` (data-story), validated at the boundary.
 * Pure (no env, no fetch): `lib/strapi.ts` reads the CMS, `components/story-preview.tsx` renders it. The block shapes follow
 * `apps/landing/src/lib/blocks.ts` but are declared here on purpose (apps do not import each other).
 */

/** The CMS locales (Strapi locale codes are the site's: `uk`, `ru`, `en`). */
export const PREVIEW_LOCALES = ['uk', 'ru', 'en'] as const
export type PreviewLocale = (typeof PREVIEW_LOCALES)[number]

/** Explicit, never `PREVIEW_LOCALES[0]`: the locale the site serves at `/`. */
export const DEFAULT_PREVIEW_LOCALE: PreviewLocale = 'uk'

/** A `?locale=` value; anything unknown (or repeated) falls back to the default locale. */
export const localeSchema = z.enum(PREVIEW_LOCALES).catch(DEFAULT_PREVIEW_LOCALE)

/** Strapi 5 `documentId`s are short alphanumeric ids; the pattern keeps anything else out of a request path. */
export const documentIdSchema = z.string().regex(/^[A-Za-z0-9]{1,64}$/)

/** The `/api/draft` query: both fields are required (the handler never redirects to a caller-chosen path). */
export const draftParamsSchema = z.object({
  documentId: documentIdSchema,
  locale: z.enum(PREVIEW_LOCALES)
})
export type DraftParams = z.infer<typeof draftParamsSchema>

/** In-app paths (the only place they are built). */
export const PREVIEW_PATH = '/preview'
export const DRAFT_ENABLE_PATH = '/api/draft'

export function previewPath(documentId: string, locale: PreviewLocale): string {
  return `${PREVIEW_PATH}/${encodeURIComponent(documentId)}?locale=${locale}`
}

export function draftEnablePath(documentId: string, locale: PreviewLocale): string {
  return `${DRAFT_ENABLE_PATH}?documentId=${encodeURIComponent(documentId)}&locale=${locale}`
}

// Strapi 5 "Blocks" rich text (JSON).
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
export type MediaRef = {
  url: string
  alternativeText?: string | null | undefined
  width?: number | null | undefined
  height?: number | null | undefined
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

export const mediaRefSchema: z.ZodType<MediaRef> = z.object({
  url: z.string(),
  alternativeText: z.string().nullish(),
  width: z.number().nullish(),
  height: z.number().nullish()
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

const blockNodeSchema: z.ZodType<BlockNode> = z.union([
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

/** The dynamic-zone components the console knows how to draw. A malformed one fails the parse; a different one is "unsupported". */
const KNOWN_COMPONENTS = ['blocks.rich-text', 'blocks.stat'] as const

const storyBlockSchema = z.union([
  z.discriminatedUnion('__component', [
    z.object({ __component: z.literal('blocks.rich-text'), body: blocksSchema }),
    z.object({
      __component: z.literal('blocks.stat'),
      label: z.string(),
      value: z.string(),
      unit: z.string().nullish(),
      note: z.string().nullish()
    })
  ]),
  // A component an editor added in Strapi that the console does not know yet: shown as a placeholder, not an error.
  // Its fields are dropped and the name moves to a literal discriminant so the three kinds narrow cleanly.
  z
    .object({ __component: z.string().refine(name => !(KNOWN_COMPONENTS as readonly string[]).includes(name)) })
    .transform(block => ({ __component: 'unsupported' as const, name: block.__component }))
])
export type StoryBlock = z.infer<typeof storyBlockSchema>

const seoSchema = z.object({ metaTitle: z.string().nullish(), metaDescription: z.string().nullish() })

/** What every list row carries (`fields` keeps the list light: no blocks, no media). */
export const storyRowSchema = z.object({
  documentId: z.string(),
  /** Absent in a list (the request already names the locale). */
  locale: z.string().nullish(),
  title: z.string(),
  slug: z.string(),
  updatedAt: z.string()
})
export type StoryRow = z.infer<typeof storyRowSchema>

/** The published copy of a document: only enough to tell whether the draft moved on. */
export const publishedRowSchema = z.object({ documentId: z.string(), updatedAt: z.string() })

/** One draft entry with its blocks, cover and SEO (`populate`). */
export const storySchema = storyRowSchema.extend({
  createdAt: z.string().nullish(),
  summary: z.string().nullish(),
  brandSlug: z.string().nullish(),
  regionSlug: z.string().nullish(),
  blocks: z.array(storyBlockSchema).nullish(),
  cover: mediaRefSchema.nullish(),
  seo: seoSchema.nullish()
})
export type Story = z.infer<typeof storySchema>

/** Strapi 5 list envelope (page-based pagination; only the total is used). */
export const listEnvelopeSchema = <S extends z.ZodType>(entry: S) =>
  z.object({ data: z.array(entry), meta: z.object({ pagination: z.object({ total: z.number() }) }) })

/** Strapi 5 single-entry envelope. */
export const oneEnvelopeSchema = z.object({ data: storySchema })

/**
 * `new` = no published copy, `changed` = the draft was saved after the last publish, `published` = same as live.
 * Strapi's own "Modified" badge compares the two `updatedAt`s the same way; a second of slack covers the publish writing both rows.
 */
export type StoryState = 'new' | 'changed' | 'published'

const PUBLISH_SLACK_MS = 1000

export function storyState(draftUpdatedAt: string, publishedUpdatedAt: string | undefined): StoryState {
  if (publishedUpdatedAt === undefined) return 'new'
  const gap = Date.parse(draftUpdatedAt) - Date.parse(publishedUpdatedAt)
  return Number.isFinite(gap) && gap > PUBLISH_SLACK_MS ? 'changed' : 'published'
}

/** Only web links and mail links are links; a `javascript:` or `data:` url from the CMS renders as plain text. */
export function safeHref(url: string): string | null {
  const value = url.trim()
  return /^(https?:\/\/|mailto:)/i.test(value) ? value : null
}

/** A CMS media url made absolute (the local upload provider returns a path on the CMS host, the S3 provider a full url). */
export function absoluteMediaUrl(cmsUrl: string, url: string): string {
  try {
    const absolute = new URL(url, `${cmsUrl}/`)
    return absolute.protocol === 'https:' || absolute.protocol === 'http:' ? absolute.toString() : ''
  } catch {
    return ''
  }
}
