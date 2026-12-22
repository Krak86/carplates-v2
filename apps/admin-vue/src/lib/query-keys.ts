import type { AdminCmsQueryInput, AdminCmsType } from '@carplates/shared'

/**
 * Every Vue Query key in one place, most general first, so `invalidateQueries({ queryKey: cmsKeys.all })` reaches all CMS data and a
 * test can assert a key without running a query.
 */
export const cmsKeys = {
  all: ['cms'] as const,
  /** Draft / published / unpublished document counts of one content type (home view). */
  count: (type: AdminCmsType) => [...cmsKeys.all, 'count', type] as const,
  /** One page of a list (the drafts page, 4.4). */
  list: (type: AdminCmsType, query: AdminCmsQueryInput = {}) => [...cmsKeys.all, 'list', type, query] as const,
  /** The brand slug of every data story, drafts and published (content gaps page, 4.5). */
  brandSlugs: () => [...cmsKeys.all, 'brand-slugs'] as const
}

/** GraphQL catalog data (the public `makes` query). */
export const catalogKeys = {
  all: ['catalog'] as const,
  makes: () => [...catalogKeys.all, 'makes'] as const
}
