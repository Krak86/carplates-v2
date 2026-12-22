import { strapiEntrySchema } from '@carplates/shared'
import type { AdminCmsType } from '@carplates/shared'
import { z } from 'zod'

import { CMS_ADMIN_URL } from '@/lib/urls'

/**
 * The fields the drafts page reads, on top of the system fields. The four content types name their headline differently (`title`,
 * `question` for an FAQ, `key` + `title` for a landing block), so one schema lists every candidate; each is optional and nullable
 * because Strapi leaves an unset field out or `null`.
 */
export const cmsListEntrySchema = strapiEntrySchema.extend({
  title: z.string().nullish(),
  question: z.string().nullish(),
  key: z.string().nullish(),
  slug: z.string().nullish(),
  /** Data stories only: the make a story is about (the make's URL slug, `bmw`). The content gaps page matches it with a make id. */
  brandSlug: z.string().nullish()
})
export type CmsListEntry = z.infer<typeof cmsListEntrySchema>

/** What a row calls the entry: its headline, else the FAQ question, else the landing block key, else the document id. */
export const entryTitle = (entry: CmsListEntry): string =>
  entry.title?.trim() || entry.question?.trim() || entry.key?.trim() || entry.documentId

// A `Record` keeps this list complete when a content type is added to the shared contract.
export const CMS_TYPE_LABELS: Record<AdminCmsType, string> = {
  articles: 'Articles',
  'data-stories': 'Data stories',
  faqs: 'FAQ',
  'landing-blocks': 'Landing blocks'
}

/** Strapi content type uid of each type, the piece of a Content Manager URL (`api::article.article`). */
const CONTENT_TYPE_UIDS: Record<AdminCmsType, string> = {
  articles: 'api::article.article',
  'data-stories': 'api::data-story.data-story',
  faqs: 'api::faq.faq',
  'landing-blocks': 'api::landing-block.landing-block'
}

const contentManagerUrl = (type: AdminCmsType): string =>
  `${CMS_ADMIN_URL}/content-manager/collection-types/${CONTENT_TYPE_UIDS[type]}`

/** The edit page of a document in the Strapi admin (another host behind Cloudflare Access: it asks for the login first). */
export const cmsEditUrl = (type: AdminCmsType, documentId: string): string =>
  `${contentManagerUrl(type)}/${encodeURIComponent(documentId)}`

/** The empty "create" form of a content type in the Strapi admin (a URL cannot prefill it; quick-create is 4.6). */
export const cmsCreateUrl = (type: AdminCmsType): string => `${contentManagerUrl(type)}/create`

const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

/** "22 Dec 2026, 14:05", or "-" for a value that is not a date. */
export function formatUpdated(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '-' : dateTime.format(date)
}
