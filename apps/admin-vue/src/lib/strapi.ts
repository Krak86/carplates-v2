import { ADMIN_CMS_MAX_PAGE_SIZE, adminCmsQuerySchema, strapiListSchema } from '@carplates/shared'
import type { AdminCmsQueryInput, AdminCmsStatus, AdminCmsType, StrapiPagination } from '@carplates/shared'
import type { z } from 'zod'

import { CMS_LIST_URL } from '@/lib/urls'

/** Strapi 5's list envelope: flat entries and `meta.pagination` (same shape as the api proxy passes through). */
export type StrapiList<T> = { data: T[]; meta: { pagination: StrapiPagination } }

export type StrapiErrorKind = 'network' | 'status' | 'schema'

/**
 * Why a CMS call failed. `status` is the HTTP status whenever an answer arrived: 401 / 403 = not an admin session, 503 = the api has
 * no CMS configured, 502 = the CMS did not answer. The message never carries response content.
 */
export class StrapiError extends Error {
  constructor(
    readonly kind: StrapiErrorKind,
    message: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'StrapiError'
  }
}

/** The proxy URL of one list (the query is parsed first, so a bad value throws here instead of reaching the server). */
export function cmsListUrl(type: AdminCmsType, query: AdminCmsQueryInput = {}): string {
  const { status, page, pageSize } = adminCmsQuerySchema.parse(query)
  const params = new URLSearchParams({ status, page: String(page), pageSize: String(pageSize) })
  return `${CMS_LIST_URL}/${type}?${params.toString()}`
}

const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError'

/** One page of a content type, validated against `entrySchema` (the system fields plus whatever fields the caller reads). */
export async function fetchCmsList<S extends z.ZodType>(
  type: AdminCmsType,
  entrySchema: S,
  query: AdminCmsQueryInput = {},
  signal?: AbortSignal
): Promise<StrapiList<z.output<S>>> {
  let response: Response
  try {
    response = await fetch(cmsListUrl(type, query), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal
    })
  } catch (error) {
    // A cancelled query must stay an abort for Vue Query, not turn into a failure.
    if (isAbort(error)) throw error
    throw new StrapiError('network', 'The API did not answer')
  }
  if (!response.ok) throw new StrapiError('status', `The CMS proxy answered ${response.status}`, response.status)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new StrapiError('schema', 'The CMS proxy did not answer with JSON', response.status)
  }
  const parsed = strapiListSchema(entrySchema).safeParse(body)
  if (!parsed.success)
    throw new StrapiError('schema', 'The CMS answer does not match the expected shape', response.status)
  return parsed.data
}

/** A list read to the end never needs more pages than this (100 x 100 entries); it stops a pagination bug from looping. */
const MAX_PAGES = 100

/** Every entry of one content type and copy: page 1, then the other pages from `meta.pagination.pageCount`, in order. */
export async function fetchAllCmsEntries<S extends z.ZodType>(
  type: AdminCmsType,
  entrySchema: S,
  status: AdminCmsStatus,
  signal?: AbortSignal
): Promise<z.output<S>[]> {
  const pageSize = ADMIN_CMS_MAX_PAGE_SIZE
  const first = await fetchCmsList(type, entrySchema, { status, page: 1, pageSize }, signal)
  const lastPage = Math.min(first.meta.pagination.pageCount, MAX_PAGES)
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, lastPage - 1) }, (_, index) =>
      fetchCmsList(type, entrySchema, { status, page: index + 2, pageSize }, signal)
    )
  )
  return [first, ...rest].flatMap(list => list.data)
}
