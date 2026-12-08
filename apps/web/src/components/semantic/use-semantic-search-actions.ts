import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { ApiError } from '@/lib/api'
import { semanticSearchQuery } from '@/lib/queries'

import { toSemanticLang } from './helpers'

export type SemanticState = 'idle' | 'offline' | 'pending' | 'unavailable' | 'failed' | 'found' | 'miss'

/** Data fetching for the home free-text fallback: the answer plus one derived state the view and the announcer share. */
export function useSemanticSearchActions(q: string) {
  const { i18n } = useTranslation()
  const online = useOnlineStatus()
  const lang = toSemanticLang(i18n.language)
  const query = useQuery({ ...semanticSearchQuery(q, lang), enabled: !!q && online })

  let state: SemanticState = 'idle'
  if (q) {
    if (query.data) state = query.data.miss ? 'miss' : 'found'
    else if (!online) state = 'offline'
    else if (query.error instanceof ApiError && query.error.status === 503) state = 'unavailable'
    else if (query.isError) state = 'failed'
    else state = 'pending'
  }
  return { state, hits: query.data?.hits ?? [] }
}
