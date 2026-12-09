import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { SemanticHit } from '@carplates/shared'

import { hitKind, safeHitUrl } from './helpers'

type Props = {
  hit: SemanticHit
}

/** One typed result card (model / recall / help); a hit with a page is one link, the title is the link text. */
export default function SemanticHitCard({ hit }: Props): ReactNode {
  const { t } = useTranslation()
  const url = safeHitUrl(hit.url)
  const kind = hitKind(hit)

  return (
    <li className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]/20 px-3 py-2 text-left">
      <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-[var(--color-muted)] uppercase">
        {t(`search.semantic.kind.${kind}`)}
        {kind === 'faults' && (
          <span className="rounded border border-[var(--color-border)] px-1 normal-case">
            {t('search.semantic.faultsChip')}
          </span>
        )}
      </p>
      <h3 className="font-medium">
        {url ? (
          <Link to={url} className="text-primary underline hover:no-underline">
            {hit.title}
          </Link>
        ) : (
          hit.title
        )}
      </h3>
      <p className="text-sm text-[var(--color-muted)]">{hit.snippet}</p>
      {kind === 'faults' && (
        <p className="mt-1 text-xs text-[var(--color-muted)]">{t('search.semantic.faultsCaveat')}</p>
      )}
    </li>
  )
}
