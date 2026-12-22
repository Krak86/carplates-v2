import 'server-only'

import { cacheLife, cacheTag } from 'next/cache'

import { gqlQuery } from '@/lib/apollo'
import { DASHBOARD_QUERY, DASHBOARD_VARIABLES, dashboardSchema, STATS_TAG } from '@/lib/dashboard'
import type { Dashboard } from '@/lib/dashboard'

/**
 * The dashboard's admin data, shared by every signed-in admin: one entry for the whole console, so it must not read
 * the session or any header (no `actingEmail`, a read is not audited). `minutes` = fresh for 5 min on the client,
 * revalidated in the background after 1 min; a Server Action refreshes it at once with `revalidateTag(STATS_TAG)`.
 * A failure throws and is not cached; the caller shows the error state.
 */
export async function getDashboard(): Promise<Dashboard> {
  'use cache'
  cacheLife('minutes')
  cacheTag(STATS_TAG)
  return gqlQuery({ query: DASHBOARD_QUERY, schema: dashboardSchema, variables: DASHBOARD_VARIABLES })
}
