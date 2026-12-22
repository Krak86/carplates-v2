import 'server-only'

import { adminCheckResponseSchema } from '@carplates/shared'

import { apiGet } from '@/lib/api'
import type { ApiConfig } from '@/lib/api'

export type AdminCheckResult = 'admin' | 'not-admin' | 'unavailable'

const CHECK_TIMEOUT_MS = 5000

/**
 * Asks the API (`GET /api/admin/check?email=`, apps/api `AdminController.check`) whether `email` is an admin. Fails closed:
 * anything but a valid `{ admin: boolean }` answer (network error, timeout, 401, 5xx, bad body) is `'unavailable'`,
 * which callers treat as a refusal.
 */
export async function checkAdmin(
  email: string,
  config: ApiConfig,
  fetchImpl: typeof fetch = fetch
): Promise<AdminCheckResult> {
  try {
    const { admin } = await apiGet(
      config,
      { path: '/api/admin/check', query: { email }, schema: adminCheckResponseSchema, timeoutMs: CHECK_TIMEOUT_MS },
      fetchImpl
    )
    return admin ? 'admin' : 'not-admin'
  } catch (error) {
    console.error('admin check failed:', error instanceof Error ? error.message : 'unknown error')
    return 'unavailable'
  }
}
