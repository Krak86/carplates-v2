import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import type { SemanticLang, SemanticSource } from '@carplates/shared'

import { adminVectorMissesQuery, adminVectorsQuery } from '@/lib/queries'
import { applyParams } from '@/routes/admin/logs/helpers'
import { canSearch, DEFAULT_VECTOR_LANG, parseFilters } from './helpers'

/** Filter state lives in the URL (shareable between admins); the query runs once the text is long enough. */
export function useAdminVectorsActions() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = parseFilters(searchParams)

  const base = adminVectorsQuery({ q: filters.q, lang: filters.lang, source: filters.source })
  const vectors = useQuery({ ...base, enabled: canSearch(filters.q) })
  const misses = useQuery(adminVectorMissesQuery())

  const update = (patch: Record<string, string | undefined>): void =>
    setSearchParams(current => applyParams(current, patch), { replace: true })

  return {
    filters,
    vectors,
    misses,
    setQuery: (q: string): void => update({ q: q.trim() || undefined }),
    /** One URL update for a picked miss (two functional updates in a row would both start from the same params). */
    setSearch: (q: string, lang: SemanticLang): void =>
      update({ q: q.trim() || undefined, lang: lang === DEFAULT_VECTOR_LANG ? undefined : lang }),
    setLang: (lang: SemanticLang): void => update({ lang: lang === DEFAULT_VECTOR_LANG ? undefined : lang }),
    setSource: (source: SemanticSource | ''): void => update({ source: source || undefined })
  }
}
