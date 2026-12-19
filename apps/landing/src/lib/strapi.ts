import { z } from 'zod'

import { blocksSchema, mediaRefSchema } from './blocks.ts'
import { fetchJson, type FetchLike } from './http.ts'
import { LOCALES, type Locale } from './locales.ts'

/** Strapi 5 REST (apps/cms): schemas of the four content types and a paginated, published-only reader. */

const seoSchema = z.object({ metaTitle: z.string().nullish(), metaDescription: z.string().nullish() })

// `publishedAt` is required (not nullish): with `status=published` every entry has one, so a draft that slipped through
// fails the build instead of reaching the site. Strapi's numeric `id` is dropped: the loaders set a string id (locale + slug).
const baseFields = {
  documentId: z.string(),
  locale: z.enum(LOCALES),
  publishedAt: z.string(),
  updatedAt: z.string()
}

export const articleSchema = z.object({
  ...baseFields,
  title: z.string(),
  slug: z.string(),
  excerpt: z.string().nullish(),
  body: blocksSchema,
  cover: mediaRefSchema.nullish(),
  seo: seoSchema.nullish()
})
export type Article = z.infer<typeof articleSchema>

const storyBlockSchema = z.discriminatedUnion('__component', [
  z.object({ __component: z.literal('blocks.rich-text'), body: blocksSchema }),
  z.object({
    __component: z.literal('blocks.stat'),
    label: z.string(),
    value: z.string(),
    unit: z.string().nullish(),
    note: z.string().nullish()
  })
])
export type StoryBlock = z.infer<typeof storyBlockSchema>

export const dataStorySchema = z.object({
  ...baseFields,
  title: z.string(),
  slug: z.string(),
  summary: z.string().nullish(),
  brandSlug: z.string().nullish(),
  regionSlug: z.string().nullish(),
  blocks: z.array(storyBlockSchema).nullish(),
  cover: mediaRefSchema.nullish(),
  seo: seoSchema.nullish()
})
export type DataStory = z.infer<typeof dataStorySchema>

export const landingBlockSchema = z.object({
  ...baseFields,
  key: z.string(),
  title: z.string(),
  body: blocksSchema.nullish(),
  ctaLabel: z.string().nullish(),
  ctaUrl: z.string().nullish(),
  image: mediaRefSchema.nullish(),
  order: z.number().nullish()
})
export type LandingBlock = z.infer<typeof landingBlockSchema>

export const FAQ_CATEGORIES = ['general', 'plates', 'vin', 'privacy', 'data'] as const
export const faqSchema = z.object({
  ...baseFields,
  question: z.string(),
  answer: blocksSchema,
  category: z.enum(FAQ_CATEGORIES).nullish(),
  order: z.number().nullish()
})
export type Faq = z.infer<typeof faqSchema>

const pageSchema = z.object({
  data: z.array(z.unknown()),
  meta: z.object({ pagination: z.object({ page: z.number(), pageCount: z.number(), total: z.number() }) })
})

export type StrapiConfig = {
  baseUrl: string
  token?: string | undefined
  fetchImpl?: FetchLike | undefined
  sleep?: ((ms: number) => Promise<void>) | undefined
}

export type StrapiCollection = {
  /** REST plural name: `articles`, `data-stories`, `landing-blocks`, `faqs`. */
  path: string
  populate: readonly string[]
}

export const COLLECTIONS = {
  articles: { path: 'articles', populate: ['cover', 'seo'] },
  dataStories: { path: 'data-stories', populate: ['cover', 'seo', 'blocks'] },
  landingBlocks: { path: 'landing-blocks', populate: ['image'] },
  faqs: { path: 'faqs', populate: [] }
} as const satisfies Record<string, StrapiCollection>

const PAGE_SIZE = 100

/** Every published entry of a collection in one locale, validated. `status=published` is always sent (the build token can read drafts). */
export async function fetchPublished<S extends z.ZodType>(
  config: StrapiConfig,
  collection: StrapiCollection,
  locale: Locale,
  schema: S
): Promise<z.infer<S>[]> {
  const out: z.infer<S>[] = []
  for (let page = 1, pageCount = 1; page <= pageCount; page++) {
    const params = new URLSearchParams({
      locale,
      status: 'published',
      'pagination[page]': String(page),
      'pagination[pageSize]': String(PAGE_SIZE)
    })
    for (const field of collection.populate) params.set(`populate[${field}]`, 'true')
    const url = `${config.baseUrl}/api/${collection.path}?${params.toString()}`
    const body = pageSchema.parse(
      await fetchJson(url, {
        ...(config.token ? { headers: { authorization: `Bearer ${config.token}` } } : {}),
        ...(config.fetchImpl ? { fetchImpl: config.fetchImpl } : {}),
        ...(config.sleep ? { sleep: config.sleep } : {})
      })
    )
    pageCount = body.meta.pagination.pageCount
    for (const item of body.data) {
      const parsed = schema.safeParse(item)
      if (!parsed.success) {
        throw new Error(
          `Strapi ${collection.path} (${locale}) entry failed validation: ${z.prettifyError(parsed.error)}`
        )
      }
      out.push(parsed.data)
    }
  }
  return out
}

/** Media urls: the S3 provider returns absolute urls (media.carsua.app), the local provider a path on the CMS host. */
export function absoluteMediaUrl(baseUrl: string, url: string): string {
  return new URL(url, `${baseUrl}/`).toString()
}
