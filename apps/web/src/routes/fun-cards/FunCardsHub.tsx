import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import Card from '@/components/ui/Card'

import { DOC_KINDS } from './types'

const EMOJI = { licence: '🪪', registration: '📄', policy: '🛡️' } as const

/** `/fun-cards` without a valid `?doc=`: one tile per document. */
export default function FunCardsHub(): ReactNode {
  const { t } = useTranslation()
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {DOC_KINDS.map(doc => (
        <Link
          key={doc}
          to={`/fun-cards?doc=${doc}`}
          viewTransition
          className="rounded-xl transition-transform hover:-translate-y-0.5 focus-visible:outline-2"
        >
          <Card className="h-full">
            <div className="text-4xl" aria-hidden>
              {EMOJI[doc]}
            </div>
            <h2 className="mt-2 text-lg font-semibold">{t(`funCards.doc.${doc}`)}</h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">{t(`funCards.docDesc.${doc}`)}</p>
          </Card>
        </Link>
      ))}
    </div>
  )
}
