import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { adminCmsListResponseSchema } from '@carplates/shared'
import type { AdminCmsListResponse, AdminCmsQuery, AdminCmsType } from '@carplates/shared'

import { FetchJsonError, fetchJson } from '@/common/fetch-json.js'
import { cmsDraftsEnabled, loadEnv } from '@/env.js'

const CMS_TIMEOUT_MS = 8_000
/** One page of at most ADMIN_CMS_MAX_PAGE_SIZE entries with rich-text bodies. */
const CMS_MAX_BYTES = 8 * 1024 * 1024

/** The Strapi REST URL of a list: Strapi 5 `status`, page-based pagination with a total, newest edit first. */
export const buildCmsListUrl = (baseUrl: string, type: AdminCmsType, query: AdminCmsQuery): URL => {
  const url = new URL(`/api/${type}`, baseUrl)
  url.searchParams.set('status', query.status)
  url.searchParams.set('pagination[page]', String(query.page))
  url.searchParams.set('pagination[pageSize]', String(query.pageSize))
  url.searchParams.set('pagination[withCount]', 'true')
  url.searchParams.set('sort', 'updatedAt:desc')
  return url
}

/** Read-only drafts for the Vue admin: the Strapi content API token never leaves this class (`docs/stack-expansion-plan.md` Phase 4). */
@Injectable()
export class CmsDraftsService {
  private readonly logger = new Logger(CmsDraftsService.name)

  async list(type: AdminCmsType, query: AdminCmsQuery): Promise<AdminCmsListResponse> {
    const env = loadEnv()
    if (!cmsDraftsEnabled(env) || !env.CMS_URL || !env.CMS_DRAFTS_TOKEN) {
      throw new ServiceUnavailableException('The CMS is not configured')
    }
    try {
      return await fetchJson(buildCmsListUrl(env.CMS_URL, type, query), adminCmsListResponseSchema, {
        timeoutMs: CMS_TIMEOUT_MS,
        maxBytes: CMS_MAX_BYTES,
        // The base URL is operator-configured (compose service name in production), the path pieces come from an enum.
        allowInternal: true,
        init: {
          method: 'GET',
          headers: { Accept: 'application/json', Authorization: `Bearer ${env.CMS_DRAFTS_TOKEN}` }
        }
      })
    } catch (err) {
      // The message of a FetchJsonError carries no response content, so it is safe to log; the client gets a fixed string.
      const detail = err instanceof FetchJsonError ? `${err.kind}${err.status ? ` ${err.status}` : ''}` : 'unexpected'
      this.logger.warn(`CMS ${type} list failed: ${detail}`)
      throw new BadGatewayException('The CMS did not answer')
    }
  }
}
