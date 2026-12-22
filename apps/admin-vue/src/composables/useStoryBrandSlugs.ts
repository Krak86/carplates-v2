import { useQuery } from '@tanstack/vue-query'

import { cmsListEntrySchema } from '@/lib/cms-entries'
import { cmsKeys } from '@/lib/query-keys'
import { fetchAllCmsEntries } from '@/lib/strapi'

/**
 * The brand slug of every data story, read through all pages of the drafts and the published list (a story with a live copy is in
 * both; the union is what counts). Stories without a brand (a region story) are left out. Only the default locale is read.
 */
export async function fetchStoryBrandSlugs(signal?: AbortSignal): Promise<string[]> {
  const [drafts, published] = await Promise.all([
    fetchAllCmsEntries('data-stories', cmsListEntrySchema, 'draft', signal),
    fetchAllCmsEntries('data-stories', cmsListEntrySchema, 'published', signal)
  ])
  const slugs = [...drafts, ...published].flatMap(entry => (entry.brandSlug?.trim() ? [entry.brandSlug.trim()] : []))
  return [...new Set(slugs)]
}

export function useStoryBrandSlugs() {
  return useQuery({
    queryKey: cmsKeys.brandSlugs(),
    queryFn: ({ signal }) => fetchStoryBrandSlugs(signal)
  })
}
