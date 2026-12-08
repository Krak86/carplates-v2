import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AdminIlikeHit } from '@carplates/shared'

type Props = {
  hits: AdminIlikeHit[]
  /** Chunk ids of the vector hits, to mark what both searches found. */
  vectorIds: Set<number>
}

export default function IlikeList({ hits, vectorIds }: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="vectors-ilike-title" className="space-y-2">
      <h2 id="vectors-ilike-title" className="text-base font-semibold">
        {t('admin.vectors.ilikeTitle')}
      </h2>
      {hits.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">{t('admin.vectors.ilikeEmpty')}</p>
      ) : (
        <ul className="divide-y divide-[var(--color-border)] overflow-hidden rounded-lg border border-[var(--color-border)] text-sm">
          {hits.map(hit => (
            <li key={hit.chunkId} className="px-2 py-1">
              <div className="font-medium">
                {hit.title}
                {vectorIds.has(hit.chunkId) && (
                  <span className="ml-2 text-xs font-normal text-[var(--color-muted)]">
                    {t('admin.vectors.alsoVector')}
                  </span>
                )}
              </div>
              <div className="font-mono text-xs break-all text-[var(--color-muted)]">
                {hit.source} / {hit.docId} / #{hit.chunkId}
              </div>
              <div className="mt-1 text-xs">{hit.snippet}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
