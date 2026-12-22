import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException
} from '@nestjs/common'
import { z } from 'zod'
import { ADMIN_STORY_DRAFT_LOCALE, adminStoryDraftResponseSchema } from '@carplates/shared'
import type { AdminStoryDraftRequest, AdminStoryDraftResponse } from '@carplates/shared'

import { FetchJsonError, fetchJson } from '@/common/fetch-json.js'
import { cmsStoryCreateEnabled, loadEnv } from '@/env.js'

const CMS_TIMEOUT_MS = 8_000
/** The answer is one entry without relations; this only stops a runaway upstream. */
const CMS_MAX_BYTES = 256 * 1024

/** Strapi's single-entry envelope; only the document id is read, the rest of the entry stays upstream. */
const createdSchema = z.object({ data: z.looseObject({ documentId: z.string().min(1) }) })

/**
 * The body Strapi 5 expects: `{ data }` with the dynamic-zone entries tagged by `__component`. Built from the parsed request only
 * (known fields, never a caller-chosen key), so the caller cannot reach `publishedAt`, `locale`, `cover` or `seo`.
 */
export const buildStoryCreateBody = (request: AdminStoryDraftRequest): { data: Record<string, unknown> } => ({
  data: {
    title: request.title,
    slug: request.slug,
    ...(request.summary ? { summary: request.summary } : {}),
    ...(request.brandSlug ? { brandSlug: request.brandSlug } : {}),
    ...(request.stats?.length ? { blocks: request.stats.map(stat => ({ __component: 'blocks.stat', ...stat })) } : {})
  }
})

/**
 * The one write the Vue admin makes: an unpublished data story. It uses its own token (`CMS_STORY_CREATE_TOKEN`, a Strapi Custom
 * token with only `create` on Data stories), never the read-only drafts token, and never leaves the token to the browser.
 */
@Injectable()
export class CmsStoryCreateService {
  private readonly logger = new Logger(CmsStoryCreateService.name)

  async create(request: AdminStoryDraftRequest): Promise<AdminStoryDraftResponse> {
    const env = loadEnv()
    if (!cmsStoryCreateEnabled(env) || !env.CMS_URL || !env.CMS_STORY_CREATE_TOKEN) {
      throw new ServiceUnavailableException('The CMS is not configured')
    }
    // A fixed path: the content type and the query are constants, only the body carries the request.
    const url = new URL('/api/data-stories', env.CMS_URL)
    url.searchParams.set('locale', ADMIN_STORY_DRAFT_LOCALE)
    url.searchParams.set('status', 'draft')
    try {
      const created = await fetchJson(url, createdSchema, {
        timeoutMs: CMS_TIMEOUT_MS,
        maxBytes: CMS_MAX_BYTES,
        // The base URL is operator-configured (compose service name in production).
        allowInternal: true,
        init: {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.CMS_STORY_CREATE_TOKEN}`
          },
          body: JSON.stringify(buildStoryCreateBody(request))
        }
      })
      return adminStoryDraftResponseSchema.parse({ documentId: created.data.documentId })
    } catch (err) {
      // The message of a FetchJsonError carries no response content, so it is safe to log; the client gets a fixed string.
      const detail = err instanceof FetchJsonError ? `${err.kind}${err.status ? ` ${err.status}` : ''}` : 'unexpected'
      this.logger.warn(`CMS story create failed: ${detail}`)
      // Strapi answers 400 for a rule of the schema, most often a slug that is already taken (uid is unique per locale).
      if (err instanceof FetchJsonError && err.status === 400) {
        throw new UnprocessableEntityException('The CMS rejected the story (is the slug already used?)')
      }
      throw new BadGatewayException('The CMS did not answer')
    }
  }
}
