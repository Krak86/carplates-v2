import 'server-only'

import { adminCheckResponseSchema } from '@carplates/shared'

export type AdminCheckResult = 'admin' | 'not-admin' | 'unavailable'

export type AdminCheckConfig = { apiUrl: string; serviceToken: string }

const CHECK_TIMEOUT_MS = 5000

/** `GET <api>/api/admin/check?email=...` (apps/api `AdminController.check`, guarded by `x-service-token`). */
export function adminCheckUrl(apiUrl: string, email: string): string {
  const url = new URL('/api/admin/check', apiUrl)
  url.searchParams.set('email', email)
  return url.toString()
}

/**
 * Asks the API whether `email` is an admin. Fails closed: anything but a valid
 * `{ admin: boolean }` answer (network error, timeout, 401, 5xx, bad body) is `'unavailable'`,
 * which callers treat as a refusal.
 */
export async function checkAdmin(
  email: string,
  config: AdminCheckConfig,
  fetchImpl: typeof fetch = fetch
): Promise<AdminCheckResult> {
  try {
    const response = await fetchImpl(adminCheckUrl(config.apiUrl, email), {
      headers: { 'x-service-token': config.serviceToken },
      cache: 'no-store',
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS)
    })
    if (!response.ok) {
      console.error(`admin check failed: HTTP ${response.status}`)
      return 'unavailable'
    }
    const parsed = adminCheckResponseSchema.safeParse(await response.json())
    if (!parsed.success) {
      console.error('admin check failed: unexpected response body')
      return 'unavailable'
    }
    return parsed.data.admin ? 'admin' : 'not-admin'
  } catch (error) {
    console.error('admin check failed:', error instanceof Error ? error.name : 'unknown error')
    return 'unavailable'
  }
}
