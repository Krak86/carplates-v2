import { z } from 'zod'

/**
 * Admin "quick-create a data story draft" (`POST /api/admin/cms/data-stories`): the one write of the Vue admin. The api holds a
 * separate Strapi token that may only `create` data stories; the draft is created unpublished and finished in Strapi. The body lists
 * the known fields only (`strictObject`: an unknown key is a 400), so a caller can never choose a Strapi path, a locale, a status or
 * a component. The limits mirror `apps/cms/src/api/data-story/content-types/data-story/schema.json` and `blocks/stat.json`.
 * Own contract file (admin-only, never cached); new fields are `.nullable().optional()`.
 */

export const ADMIN_STORY_DRAFT_PATH = '/api/admin/cms/data-stories'

/** The locale a quick-created draft gets: the Strapi default locale (the other locales are translated in Strapi). */
export const ADMIN_STORY_DRAFT_LOCALE = 'uk'

/** The slug / brandSlug shape of the Strapi schema (`regex` of `brandSlug`). */
export const STORY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const STORY_TITLE_MAX = 160
export const STORY_SLUG_MAX = 160
export const STORY_SUMMARY_MAX = 400
export const STORY_BRAND_SLUG_MAX = 64
export const STORY_MAX_STATS = 4

const slug = (max: number) =>
  z.string().max(max).regex(STORY_SLUG_PATTERN, 'Use lowercase letters, digits and single hyphens')

/** One `blocks.stat` component: a labelled figure. */
export const adminStoryStatSchema = z.strictObject({
  label: z.string().trim().min(1).max(120),
  value: z.string().trim().min(1).max(60),
  unit: z.string().trim().min(1).max(30).optional(),
  note: z.string().trim().min(1).max(240).optional()
})
export type AdminStoryStat = z.infer<typeof adminStoryStatSchema>

export const adminStoryDraftRequestSchema = z.strictObject({
  title: z.string().trim().min(1).max(STORY_TITLE_MAX),
  slug: slug(STORY_SLUG_MAX),
  summary: z.string().trim().min(1).max(STORY_SUMMARY_MAX).optional(),
  brandSlug: slug(STORY_BRAND_SLUG_MAX).optional(),
  /** Become `blocks.stat` components of the story, in order. */
  stats: z.array(adminStoryStatSchema).max(STORY_MAX_STATS).optional()
})
/** What the route accepts. */
export type AdminStoryDraftRequest = z.infer<typeof adminStoryDraftRequestSchema>

/** What the admin needs to open the new draft in Strapi. */
export const adminStoryDraftResponseSchema = z.object({
  documentId: z.string().min(1)
})
export type AdminStoryDraftResponse = z.infer<typeof adminStoryDraftResponseSchema>
