import 'server-only'

import type { z } from 'zod'

import { getEnv } from '@/lib/env'
import { listEnvelopeSchema, oneEnvelopeSchema, publishedRowSchema, storyRowSchema, storyState } from '@/lib/stories'
import type { PreviewLocale, Story, StoryRow, StoryState } from '@/lib/stories'

/**
 * Reads data-story **drafts** from Strapi (apps/cms) with a read-only content API token. Strapi serves `status=draft` only to such a
 * token (the `global::published-only` policy), so the token lives here, server-side, and a draft never goes through `use cache`:
 * every call is `no-store` and made at request time, after the page's session check. Every CMS URL is built in this module.
 */

export type CmsConfig = { cmsUrl: string; token: string }

/** The CMS origin and token from the validated env, or `null` when the preview is not configured (both are optional). */
export function getCmsConfig(): CmsConfig | null {
  const { CMS_URL: cmsUrl, CMS_PREVIEW_TOKEN: token } = getEnv()
  return cmsUrl && token ? { cmsUrl, token } : null
}

/** A failed CMS call. The message names the failure (status, timeout, bad body), never a URL, the token or a response body. */
export class StrapiError extends Error {
  readonly status: number | undefined

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'StrapiError'
    this.status = status
  }
}

/** One page is plenty for a draft queue; the view says when there are more. */
export const LIST_PAGE_SIZE = 100
const TIMEOUT_MS = 10_000
// Only attributes of the content type: system columns other than `updatedAt` (and `id` / `documentId`, always returned) are not requested.
const LIST_FIELDS = ['title', 'slug', 'updatedAt'] as const

/** `GET /api/data-stories` of one locale in one status, newest edit first, light fields only. */
export function storyListUrl(cmsUrl: string, locale: PreviewLocale, status: 'draft' | 'published'): string {
  const url = new URL('/api/data-stories', cmsUrl)
  url.searchParams.set('locale', locale)
  url.searchParams.set('status', status)
  LIST_FIELDS.forEach((field, index) => url.searchParams.set(`fields[${index}]`, field))
  url.searchParams.set('sort', 'updatedAt:desc')
  url.searchParams.set('pagination[page]', '1')
  url.searchParams.set('pagination[pageSize]', String(LIST_PAGE_SIZE))
  url.searchParams.set('pagination[withCount]', 'true')
  return url.toString()
}

/** `GET /api/data-stories/:documentId` with its blocks, cover and SEO (the landing populates the same three). */
export function storyUrl(cmsUrl: string, documentId: string, locale: PreviewLocale): string {
  const url = new URL(`/api/data-stories/${encodeURIComponent(documentId)}`, cmsUrl)
  url.searchParams.set('locale', locale)
  url.searchParams.set('status', 'draft')
  for (const field of ['cover', 'seo', 'blocks']) url.searchParams.set(`populate[${field}]`, 'true')
  return url.toString()
}

async function strapiGet<S extends z.ZodType>(
  config: CmsConfig,
  url: string,
  schema: S,
  fetchImpl: typeof fetch
): Promise<z.output<S>> {
  let response: Response
  try {
    response = await fetchImpl(url, {
      headers: { accept: 'application/json', authorization: `Bearer ${config.token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
  } catch (error) {
    throw new StrapiError(
      error instanceof Error && error.name === 'TimeoutError' ? 'request timed out' : 'request failed'
    )
  }
  if (!response.ok) throw new StrapiError(`HTTP ${response.status}`, response.status)
  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new StrapiError('response is not JSON', response.status)
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new StrapiError('unexpected response body', response.status)
  return parsed.data
}

export type StoryListing = {
  rows: (StoryRow & { state: StoryState })[]
  /** Drafts in this locale (can exceed `rows` when there are more than one page). */
  total: number
}

/** The drafts of a locale with whether each has a published copy and whether it moved on since (two reads, in parallel). */
export async function fetchStoryListing(
  config: CmsConfig,
  locale: PreviewLocale,
  fetchImpl: typeof fetch = fetch
): Promise<StoryListing> {
  const [drafts, published] = await Promise.all([
    strapiGet(config, storyListUrl(config.cmsUrl, locale, 'draft'), listEnvelopeSchema(storyRowSchema), fetchImpl),
    strapiGet(
      config,
      storyListUrl(config.cmsUrl, locale, 'published'),
      listEnvelopeSchema(publishedRowSchema),
      fetchImpl
    )
  ])
  const publishedAt = new Map(published.data.map(row => [row.documentId, row.updatedAt]))
  return {
    rows: drafts.data.map(row => ({ ...row, state: storyState(row.updatedAt, publishedAt.get(row.documentId)) })),
    total: drafts.meta.pagination.total
  }
}

/** The working copy of one story in one locale; `null` when the document has no such locale (or does not exist). */
export async function fetchDraftStory(
  config: CmsConfig,
  documentId: string,
  locale: PreviewLocale,
  fetchImpl: typeof fetch = fetch
): Promise<Story | null> {
  try {
    const { data } = await strapiGet(config, storyUrl(config.cmsUrl, documentId, locale), oneEnvelopeSchema, fetchImpl)
    return data
  } catch (error) {
    if (error instanceof StrapiError && error.status === 404) return null
    throw error
  }
}
