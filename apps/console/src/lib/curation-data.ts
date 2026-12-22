import 'server-only'

import { cacheLife, cacheTag } from 'next/cache'

import { gqlQuery } from '@/lib/apollo'
import { CURATION_QUERY, CURATION_TAG, CURATION_VARIABLES, curationQueueSchema } from '@/lib/curation'
import type { CurationQueue } from '@/lib/curation'

/**
 * The review queue, shared by every signed-in admin (one entry; no session, no header, no `actingEmail`: a read is not audited).
 * `minutes` = fresh for 5 min on the client, revalidated in the background after 1 min; the review Server Action expires it at
 * once with `updateTag(CURATION_TAG)`. A failure throws and is not cached; the caller shows the error state.
 */
export async function getCurationQueue(): Promise<CurationQueue> {
  'use cache'
  cacheLife('minutes')
  cacheTag(CURATION_TAG)
  const data = await gqlQuery({ query: CURATION_QUERY, schema: curationQueueSchema, variables: CURATION_VARIABLES })
  return data.wikiCandidateQueue
}
