import { defineCollection } from 'astro:content'
import type { Loader } from 'astro/loaders'

import { env } from './env.ts'
import { brandSchema, fetchBrands, fetchRegionStats, regionStatSchema } from './lib/carsua-api.ts'
import { LOCALES } from './lib/locales.ts'
import {
  COLLECTIONS,
  articleSchema,
  dataStorySchema,
  faqSchema,
  fetchPublished,
  landingBlockSchema,
  type StrapiCollection
} from './lib/strapi.ts'

import type { z } from 'zod'

// Content Layer (build time, static output). Strapi content: published only, per locale. Our API: brands and regions.
// A CMS with nothing published yields empty collections (the pages show an empty state); an unreachable or malformed
// answer throws, so the build fails and the live site stays as it is.

const strapi = { baseUrl: env.CMS_URL, token: env.CMS_API_TOKEN }
const api = { baseUrl: env.CARSUA_API_URL }
const offline = env.CONTENT_SOURCE === 'offline'

function strapiLoader<S extends z.ZodType>(
  name: string,
  collection: StrapiCollection,
  schema: S,
  idOf: (entry: z.infer<S>) => string
): Loader {
  return {
    name,
    load: async ({ store, parseData, logger, generateDigest }) => {
      store.clear()
      if (offline) {
        logger.info(`${collection.path}: CONTENT_SOURCE=offline, empty`)
        return
      }
      for (const locale of LOCALES) {
        const entries = await fetchPublished(strapi, collection, locale, schema)
        for (const entry of entries) {
          const id = idOf(entry)
          const data = await parseData({ id, data: { ...(entry as object), id } })
          store.set({ id, data, digest: generateDigest(data) })
        }
        logger.info(`${collection.path}: ${entries.length} published (${locale})`)
      }
    }
  }
}

const articles = defineCollection({
  loader: strapiLoader('strapi-articles', COLLECTIONS.articles, articleSchema, e => `${e.locale}/${e.slug}`),
  schema: articleSchema
})

const dataStories = defineCollection({
  loader: strapiLoader('strapi-data-stories', COLLECTIONS.dataStories, dataStorySchema, e => `${e.locale}/${e.slug}`),
  schema: dataStorySchema
})

const landingBlocks = defineCollection({
  loader: strapiLoader(
    'strapi-landing-blocks',
    COLLECTIONS.landingBlocks,
    landingBlockSchema,
    e => `${e.locale}/${e.key}`
  ),
  schema: landingBlockSchema
})

const faqs = defineCollection({
  loader: strapiLoader('strapi-faqs', COLLECTIONS.faqs, faqSchema, e => `${e.locale}/${e.documentId}`),
  schema: faqSchema
})

const makes = defineCollection({
  loader: {
    name: 'carsua-makes',
    load: async ({ store, parseData, logger, generateDigest }) => {
      store.clear()
      if (offline) return logger.info('makes: CONTENT_SOURCE=offline, empty')
      const brands = await fetchBrands(api, env.BRANDS_LIMIT)
      for (const brand of brands) {
        const data = await parseData({ id: brand.make, data: brand })
        store.set({ id: brand.make, data, digest: generateDigest(data) })
      }
      logger.info(`makes: ${brands.length} brands`)
    }
  },
  schema: brandSchema
})

const regionStats = defineCollection({
  loader: {
    name: 'carsua-region-stats',
    load: async ({ store, parseData, logger, generateDigest }) => {
      store.clear()
      if (offline) return logger.info('regionStats: CONTENT_SOURCE=offline, empty')
      const regions = await fetchRegionStats(api)
      for (const region of regions) {
        const data = await parseData({ id: region.region, data: region })
        store.set({ id: region.region, data, digest: generateDigest(data) })
      }
      logger.info(`regionStats: ${regions.length} regions`)
    }
  },
  schema: regionStatSchema
})

export const collections = { articles, dataStories, landingBlocks, faqs, makes, regionStats }
