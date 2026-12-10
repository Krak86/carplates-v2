import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { ApiError, isRateLimited } from '@/lib/api'
import { semanticFaultsQuery, semanticSearchQuery } from '@/lib/queries'

import { MAX_FAULT_CARDS, toSemanticLang } from './helpers'

export type SemanticState = 'idle' | 'offline' | 'pending' | 'unavailable' | 'rateLimited' | 'failed' | 'found' | 'miss'

/** Data fetching for the home free-text fallback: the answer plus one derived state the view and the announcer share. */
export function useSemanticSearchActions(q: string) {
  const { i18n } = useTranslation()
  const online = useOnlineStatus()
  const lang = toSemanticLang(i18n.language)
  const query = useQuery({ ...semanticSearchQuery(q, lang), enabled: !!q && online })
  // The faults answer is a bonus: its failure never changes the state, but the view waits for it so the cards do not jump in later.
  const faultsQuery = useQuery({ ...semanticFaultsQuery(q, lang), enabled: !!q && online })
  const faults = faultsQuery.data && !faultsQuery.data.miss ? faultsQuery.data.hits.slice(0, MAX_FAULT_CARDS) : []
  const faultsPending = faultsQuery.isPending && online

  let state: SemanticState = 'idle'
  if (q) {
    if (faultsPending && query.data) state = 'pending'
    else if (query.data) state = query.data.miss && faults.length === 0 ? 'miss' : 'found'
    else if (!online) state = 'offline'
    else if (query.error instanceof ApiError && query.error.status === 503) state = 'unavailable'
    else if (isRateLimited(query.error)) state = 'rateLimited'
    else if (query.isError) state = 'failed'
    else state = 'pending'
  }
  return { state, faults, hits: query.data?.hits ?? [] }
}
