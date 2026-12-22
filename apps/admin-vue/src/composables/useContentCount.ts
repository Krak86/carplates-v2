import { strapiEntrySchema } from '@carplates/shared'
import type { AdminCmsType } from '@carplates/shared'
import { useQuery } from '@tanstack/vue-query'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { cmsKeys } from '@/lib/query-keys'
import { fetchCmsList } from '@/lib/strapi'

export type ContentCount = {
  /** Documents with a working copy (Strapi 5: every document has a draft, so this is all of them). */
  documents: number
  /** Documents that have a live copy. */
  published: number
  /** Documents never published: the publish queue (a draft of a published document with edits is not counted). */
  unpublished: number
}

/** Two one-entry pages, only their `meta.pagination.total` is read. */
export async function fetchContentCount(type: AdminCmsType, signal?: AbortSignal): Promise<ContentCount> {
  const [draft, published] = await Promise.all([
    fetchCmsList(type, strapiEntrySchema, { status: 'draft', pageSize: 1 }, signal),
    fetchCmsList(type, strapiEntrySchema, { status: 'published', pageSize: 1 }, signal)
  ])
  const documents = draft.meta.pagination.total
  const live = published.meta.pagination.total
  return { documents, published: live, unpublished: Math.max(0, documents - live) }
}

/** Document counts of one content type; the type may be a ref or a getter. Server data: Vue Query owns it, nothing is copied to a store. */
export function useContentCount(type: MaybeRefOrGetter<AdminCmsType>) {
  return useQuery({
    queryKey: computed(() => cmsKeys.count(toValue(type))),
    queryFn: ({ signal }) => fetchContentCount(toValue(type), signal)
  })
}
