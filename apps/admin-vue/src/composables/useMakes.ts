import { useQuery } from '@tanstack/vue-query'

import { fetchMakes } from '@/lib/makes'
import { catalogKeys } from '@/lib/query-keys'

/** Every make of the catalog with its stats, biggest first (the public GraphQL `makes` query). */
export function useMakes() {
  return useQuery({
    queryKey: catalogKeys.makes(),
    queryFn: ({ signal }) => fetchMakes(signal)
  })
}
