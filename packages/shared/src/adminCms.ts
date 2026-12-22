import { z } from 'zod'

/**
 * Admin "CMS drafts" proxy (`GET /api/admin/cms/:type`): the read-only path to Strapi drafts for the Vue admin. Strapi serves
 * drafts only to a content API token (the `global::published-only` policy), and the browser must never hold one, so the api
 * holds a read-only token and passes Strapi's REST envelope through (Strapi 5: flat entries, `meta.pagination`).
 * Own contract file (admin-only, never cached); new fields are `.nullable().optional()`.
 */

export const ADMIN_CMS_PATH = '/api/admin/cms'

/** Strapi `pluralName` of the four content types of `apps/cms` (the REST path piece). */
export const ADMIN_CMS_TYPES = ['articles', 'data-stories', 'faqs', 'landing-blocks'] as const
export type AdminCmsType = (typeof ADMIN_CMS_TYPES)[number]
export const adminCmsTypeSchema = z.enum(ADMIN_CMS_TYPES)

/** Strapi 5 `?status=`: `draft` = the working copy of every document, `published` = the live copy (a subset of the documents). */
export const ADMIN_CMS_STATUSES = ['draft', 'published'] as const
export type AdminCmsStatus = (typeof ADMIN_CMS_STATUSES)[number]

export const ADMIN_CMS_MAX_PAGE_SIZE = 100
export const DEFAULT_ADMIN_CMS_PAGE_SIZE = 25

export const adminCmsQuerySchema = z.object({
  status: z.enum(ADMIN_CMS_STATUSES).default('draft'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(ADMIN_CMS_MAX_PAGE_SIZE).default(DEFAULT_ADMIN_CMS_PAGE_SIZE)
})
/** What the route accepts (strings from the URL). */
export type AdminCmsQueryInput = z.input<typeof adminCmsQuerySchema>
export type AdminCmsQuery = z.infer<typeof adminCmsQuerySchema>

const count = z.number().int().min(0)

/** `meta.pagination` of a Strapi 5 list (page-based; `withCount` is on by default). */
export const strapiPaginationSchema = z.object({
  page: count,
  pageSize: count,
  pageCount: count,
  total: count
})
export type StrapiPagination = z.infer<typeof strapiPaginationSchema>

/** The system fields every Strapi 5 entry carries; the content fields stay loose until a page needs them (4.4+). */
export const strapiEntrySchema = z.looseObject({
  id: z.number().int(),
  documentId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** `null` on the draft copy of a document, the publish time on the published copy. */
  publishedAt: z.string().nullable(),
  locale: z.string().nullish()
})
export type StrapiEntry = z.infer<typeof strapiEntrySchema>

/** Strapi's list envelope for a given entry schema. */
export const strapiListSchema = <S extends z.ZodType>(
  entry: S
): z.ZodObject<{
  data: z.ZodArray<S>
  meta: z.ZodObject<{ pagination: typeof strapiPaginationSchema }>
}> => z.object({ data: z.array(entry), meta: z.object({ pagination: strapiPaginationSchema }) })

export const adminCmsListResponseSchema = strapiListSchema(strapiEntrySchema)
export type AdminCmsListResponse = z.infer<typeof adminCmsListResponseSchema>
