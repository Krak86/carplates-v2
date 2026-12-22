import { QueryClient } from '@tanstack/vue-query'

import { StrapiError } from '@/lib/strapi'

const MAX_RETRIES = 2

/** The proxy answers 503 when the api has no CMS URL / token: configuration, not a hiccup. */
const NOT_CONFIGURED = 503

/**
 * Retry a flaky network or a 5xx (a 502 = the CMS did not answer) twice; a 4xx (not an admin, bad params), a 503 (not configured)
 * and a malformed answer will not change on a retry.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) return false
  if (!(error instanceof StrapiError)) return true
  if (error.kind === 'schema') return false
  if (error.status === undefined) return true
  return error.status >= 500 && error.status !== NOT_CONFIGURED
}

/** Server data lives here, not in Pinia. A short stale time keeps navigation cheap without hiding a fresh publish for long. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: shouldRetry, refetchOnWindowFocus: false } }
  })
}
