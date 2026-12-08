import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AdminVectorHit } from '@carplates/shared'

import { cn } from '@/lib/cn'
import { formatDistance, isPastCutoff } from './helpers'

type Props = {
  hits: AdminVectorHit[]
  cutoff: number
  /** Chunk ids that the ILIKE list contains too. */
  ilikeIds: Set<number>
}

const TH = 'px-2 py-1 text-left font-medium'
const TD = 'px-2 py-1 align-top'

export default function VectorHitsTable({ hits, cutoff, ilikeIds }: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
      <table className="w-full text-sm">
        <caption className="sr-only">{t('admin.vectors.hitsTitle')}</caption>
        <thead className="bg-[var(--color-bg)] text-xs">
          <tr>
            <th scope="col" className={TH}>
              {t('admin.vectors.colRank')}
            </th>
            <th scope="col" className={TH}>
              {t('admin.vectors.colDistance')}
            </th>
            <th scope="col" className={TH}>
              {t('admin.vectors.colDoc')}
            </th>
            <th scope="col" className={TH}>
              {t('admin.vectors.colChunk')}
            </th>
            <th scope="col" className={TH}>
              {t('admin.vectors.colModel')}
            </th>
            <th scope="col" className={TH}>
              {t('admin.vectors.colIlike')}
            </th>
          </tr>
        </thead>
        <tbody>
          {hits.map(hit => {
            const past = isPastCutoff(hit.score ?? hit.distance, cutoff)
            return (
              <tr key={hit.chunkId} className="border-t border-[var(--color-border)]">
                <td className={cn(TD, 'tabular-nums')}>{hit.rank}</td>
                <td className={cn(TD, 'font-mono whitespace-nowrap tabular-nums')}>
                  <span
                    className={cn(
                      'rounded px-1',
                      past
                        ? 'bg-red-600/15 text-red-700 dark:text-red-400'
                        : 'bg-green-600/15 text-green-800 dark:text-green-400'
                    )}
                  >
                    {formatDistance(hit.distance)}
                  </span>
                  {past && (
                    <span className="ml-1 text-xs text-red-700 dark:text-red-400">{t('admin.vectors.pastCutoff')}</span>
                  )}
                </td>
                <td className={TD}>
                  <div className="font-medium">{hit.title}</div>
                  <div className="font-mono text-xs break-all text-[var(--color-muted)]">
                    {hit.source} / {hit.docId}
                    {hit.url ? ` / ${hit.url}` : ''}
                  </div>
                  <div className="mt-1 text-xs">{hit.snippet}</div>
                </td>
                <td className={cn(TD, 'font-mono text-xs tabular-nums')}>{hit.chunkId}</td>
                <td className={cn(TD, 'font-mono text-xs break-all')}>{hit.model}</td>
                <td className={TD}>{ilikeIds.has(hit.chunkId) ? t('admin.vectors.yes') : t('admin.vectors.no')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
