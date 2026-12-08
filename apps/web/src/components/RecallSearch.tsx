import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import MarketFlag from '@/components/MarketFlag'
import { recallHitTarget } from '@/components/RdwRecalls.helpers'
import type { RecallHitTarget } from '@/components/RdwRecalls.helpers'
import { toSemanticLang } from '@/components/semantic/helpers'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { recallSearchQuery } from '@/lib/queries'
import { announce } from '@/store/announcer-store'

export const RECALL_SEARCH_MIN_LENGTH = 3
export const RECALL_SEARCH_DEBOUNCE_MS = 400

type Props = {
  /** `<makeSlug>/<modelSlug>` of the model page: the search is scoped to its recalls. */
  modelKey: string
  /** Campaign codes the lists below hold; a hit outside them has no "Show in list" button. */
  rdwCodes: readonly string[]
  caCodes: readonly string[]
  onShow: (target: RecallHitTarget) => void
}

/**
 * Semantic search over this model's EU (RDW) and Canada recalls. Online-only, no plain-text fallback: a miss or an empty
 * answer just points at the full list below. A hit offers "Show in list" only when its campaign is in the loaded lists.
 */
export default function RecallSearch({ modelKey, rdwCodes, caCodes, onShow }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const inputId = useId()
  const online = useOnlineStatus()
  const [text, setText] = useState('')
  const typed = text.replace(/\s+/g, ' ').trim()
  const debounced = useDebouncedValue(typed, RECALL_SEARCH_DEBOUNCE_MS)
  // The query follows the typed text only once it has settled (clearing the field hides results at once).
  const q = typed.length >= RECALL_SEARCH_MIN_LENGTH && debounced === typed ? typed : ''
  const query = useQuery({ ...recallSearchQuery(q, toSemanticLang(i18n.language), modelKey), enabled: !!q && online })

  const data = q ? query.data : undefined
  // A miss answer counts as empty: its hits are weak suggestions and are not shown.
  const hits = data && !data.miss ? data.hits.filter(h => recallHitTarget(h.docId)) : []
  const pending = !!q && online && query.isPending
  const offline = typed.length >= RECALL_SEARCH_MIN_LENGTH && !online

  let status: string | null = null
  if (offline) status = t('vin.recallSearch.offline')
  else if (q && query.isError) status = t('vin.recallSearch.error')
  else if (data && hits.length === 0) status = t('vin.recallSearch.empty')
  else if (hits.length > 0) status = t('vin.recallSearch.found', { count: hits.length })

  useEffect(() => {
    if (status) announce(status)
  }, [status])

  return (
    <div className="mt-2 rounded-lg bg-[var(--color-surface)]/20 p-3 text-sm">
      <label htmlFor={inputId} className="font-medium">
        {t('vin.recallSearch.label')}
      </label>
      <p className="text-xs text-[var(--color-muted)]">{t('vin.recallSearch.helper')}</p>
      <input
        id={inputId}
        type="search"
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder={t('vin.recallSearch.placeholder')}
        autoComplete="off"
        className="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-transparent px-3 py-1.5 text-base"
      />

      {pending && <p className="mt-2 text-[var(--color-muted)]">{t('vin.recallSearch.loading')}</p>}
      {status && hits.length === 0 && <p className="mt-2 text-[var(--color-muted)]">{status}</p>}

      {hits.length > 0 && (
        <ul className="mt-2 divide-y divide-[var(--color-border)]">
          {hits.map(hit => {
            const target = recallHitTarget(hit.docId)
            if (!target) return null
            const inList = (target.market === 'rdw' ? rdwCodes : caCodes).includes(target.code)
            return (
              <li key={hit.docId} className="flex items-start gap-2 py-2">
                <MarketFlag market={target.market === 'rdw' ? 'NL' : 'CA'} className="mt-1 h-3 w-4" />
                <div className="min-w-0 flex-1">
                  <p className="text-base">{hit.title}</p>
                  {hit.snippet && <p className="text-xs text-[var(--color-muted)]">{hit.snippet}</p>}
                </div>
                {inList && (
                  <button
                    type="button"
                    onClick={() => onShow(target)}
                    className="shrink-0 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-border)]/40"
                  >
                    {t('vin.recallSearch.show')}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
