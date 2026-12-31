import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import AskAssistantLink from '@/components/chat/AskAssistantLink'
import PlateGuesses from '@/components/PlateGuesses'
import { announce } from '@/store/announcer-store'

import SemanticHitCard from './SemanticHitCard'
import { useSemanticSearchActions } from './use-semantic-search-actions'

type Props = {
  q: string
}

/**
 * Free-text fallback of the home input. A miss shows "not found" first and the hits only as suggestions below it;
 * offline and a 503 (model missing / busy) get their own friendly line. The input outside keeps focus.
 */
export default function SemanticResults({ q }: Props): ReactNode {
  const { t } = useTranslation()
  const { state, faults, hits } = useSemanticSearchActions(q)

  let message: string | null = null
  if (state === 'found') message = t('search.semantic.found', { value: q })
  else if (state === 'miss') message = t('result.noResults', { value: q })
  else if (state === 'offline') message = t('search.semantic.offline')
  else if (state === 'unavailable') message = t('search.semantic.unavailable')
  else if (state === 'rateLimited') message = t('search.semantic.rateLimited')
  else if (state === 'failed') message = t('result.error')
  else if (state === 'pending') message = t('a11y.searching', { value: q })

  useEffect(() => {
    if (message) announce(message)
  }, [message])

  if (state === 'idle') return null
  if (state === 'pending') return <p className="text-[var(--color-muted)]">{t('a11y.searching', { value: q })}</p>

  const note =
    state === 'offline' || state === 'unavailable' || state === 'rateLimited' || state === 'failed' || state === 'miss'
  return (
    <section aria-labelledby="semantic-results-title" className="w-full max-w-content">
      <h2 id="semantic-results-title" className={note ? 'sr-only' : 'mb-2 text-lg font-semibold'}>
        {t('search.semantic.title', { value: q })}
      </h2>
      {note && (
        <p className="rounded bg-[var(--color-surface)]/20 px-1.5 py-0.5 text-center text-[var(--color-muted)]">
          {message}
        </p>
      )}
      <PlateGuesses value={q} className="mt-2" />
      {(state === 'found' || state === 'miss') && <AskAssistantLink question={q} className="mt-2" />}
      {(faults.length > 0 || hits.length > 0) && (
        <>
          {state === 'miss' && (
            <p className="mt-3 mb-2 text-sm text-[var(--color-muted)]">{t('search.semantic.suggestions')}</p>
          )}
          <ul className="flex flex-col gap-2">
            {faults.map(hit => (
              <SemanticHitCard key={hit.docId} hit={hit} />
            ))}
            {hits.map(hit => (
              <SemanticHitCard key={hit.docId} hit={hit} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
