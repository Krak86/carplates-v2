import { adminStoryDraftRequestSchema, adminStoryDraftResponseSchema } from '@carplates/shared'
import type { AdminStoryDraftRequest, AdminStoryDraftResponse } from '@carplates/shared'

import type { Make } from '@/lib/makes'
import { StrapiError } from '@/lib/strapi'
import { CMS_STORY_DRAFT_URL } from '@/lib/urls'

// Stories are published in the default locale (`uk`), so the prefilled text is Ukrainian; the editor finishes it in Strapi.
const numbers = new Intl.NumberFormat('uk-UA')

/**
 * The story a make starts with: title, slug and brand slug from the make, a one-line summary and two `blocks.stat` figures from
 * its registry counts. Pure. The slug is `<make id>-ukraine` (a valid `uid`; a second
 * story for the same make needs another slug, which is the 422 the page explains); the request schema checks every limit before sending.
 */
export function buildStoryDraft(make: Make): AdminStoryDraftRequest {
  const cars = numbers.format(make.cars)
  const models = numbers.format(make.modelCount)
  return {
    title: `${make.name} в Україні`,
    slug: `${make.id}-ukraine`,
    brandSlug: make.id,
    summary: `${make.name}: авто в реєстрі - ${cars}, моделей - ${models}.`,
    stats: [
      { label: `${make.name}: авто в реєстрі`, value: cars },
      { label: `${make.name}: моделей`, value: models }
    ]
  }
}

const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError'

/** `POST`s the draft through the api (the Strapi create token stays on the server). Resolves with the new document id. */
export async function createStoryDraft(
  request: AdminStoryDraftRequest,
  signal?: AbortSignal
): Promise<AdminStoryDraftResponse> {
  // A bad value throws here (a ZodError) instead of reaching the server.
  const body = adminStoryDraftRequestSchema.parse(request)
  let response: Response
  try {
    response = await fetch(CMS_STORY_DRAFT_URL, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    })
  } catch (error) {
    if (isAbort(error)) throw error
    throw new StrapiError('network', 'The API did not answer')
  }
  if (!response.ok) throw new StrapiError('status', `The CMS proxy answered ${response.status}`, response.status)

  let answer: unknown
  try {
    answer = await response.json()
  } catch {
    throw new StrapiError('schema', 'The CMS proxy did not answer with JSON', response.status)
  }
  const parsed = adminStoryDraftResponseSchema.safeParse(answer)
  if (!parsed.success)
    throw new StrapiError('schema', 'The CMS answer does not match the expected shape', response.status)
  return parsed.data
}

/** What the page tells the editor when a create fails. */
export function storyDraftErrorText(error: unknown): string {
  if (error instanceof StrapiError) {
    if (error.status === 503) return 'Story creation is not configured on this API (no Strapi create token).'
    if (error.status === 401 || error.status === 403) return 'Your session is not an admin session. Sign in again.'
    if (error.status === 422)
      return 'Strapi rejected the story, most likely because a story with this slug already exists.'
    if (error.status === 429) return 'Too many stories created in a minute. Wait a little and try again.'
    return 'The CMS did not accept the story. Try again, or create it in Strapi.'
  }
  return 'Could not create the story.'
}
