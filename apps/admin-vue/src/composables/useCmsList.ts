import type { AdminCmsQueryInput, AdminCmsType } from '@carplates/shared'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { cmsListEntrySchema } from '@/lib/cms-entries'
import { cmsKeys } from '@/lib/query-keys'
import { fetchCmsList } from '@/lib/strapi'

/**
 * One page of a content type (newest edit first, the api sorts). Type and query may be refs or getters; the previous page stays on
 * screen while the next one loads, so paging does not flash the table away.
 */
export function useCmsList(type: MaybeRefOrGetter<AdminCmsType>, query: MaybeRefOrGetter<AdminCmsQueryInput> = {}) {
  return useQuery({
    queryKey: computed(() => cmsKeys.list(toValue(type), toValue(query))),
    queryFn: ({ signal }) => fetchCmsList(toValue(type), cmsListEntrySchema, toValue(query), signal),
    placeholderData: keepPreviousData
  })
}
