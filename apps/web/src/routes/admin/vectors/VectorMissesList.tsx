import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AdminVectorMiss } from '@carplates/shared'

import { formatDistance, formatSeen } from './helpers'

type Props = {
  misses: AdminVectorMiss[]
  /** Fills the query field with a missed query. */
  onPick: (miss: AdminVectorMiss) => void
}

const TH = 'px-2 py-1 text-left font-medium'
const TD = 'px-2 py-1 align-top'

export default function VectorMissesList({ misses, onPick }: Props): ReactNode {
  const { t } = useTranslation()
  if (misses.length === 0) return <p className="text-sm text-[var(--color-muted)]">{t('admin.vectors.missesEmpty')}</p>
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
      <table className="w-full text-sm">
        <caption className="sr-only">{t('admin.vectors.missesTitle')}</caption>
        <thead className="bg-[var(--color-bg)] text-xs">
          <tr>
            <th scope="col" className={TH}>
              {t('admin.vectors.colQuery')}
            </th>
            <th scope="col" className={TH}>
              {t('admin.vectors.colLang')}
            </th>
            <th scope="col" className={TH}>
              {t('admin.vectors.colCount')}
            </th>
            <th scope="col" className={TH}>
              {t('admin.vectors.colBest')}
            </th>
            <th scope="col" className={TH}>
              {t('admin.vectors.colSeen')}
            </th>
          </tr>
        </thead>
        <tbody>
          {misses.map(miss => (
            <tr key={`${miss.lang}|${miss.queryNorm}`} className="border-t border-[var(--color-border)]">
              <td className={TD}>
                <button
                  type="button"
                  onClick={() => onPick(miss)}
                  className="text-left font-medium break-all text-[var(--color-primary)]"
                >
                  {miss.queryNorm}
                </button>
              </td>
              <td className={TD}>{miss.lang}</td>
              <td className={TD + ' tabular-nums'}>{miss.hits}</td>
              <td className={TD + ' font-mono tabular-nums'}>
                {miss.bestScore === null ? '-' : formatDistance(miss.bestScore)}
              </td>
              <td className={TD + ' whitespace-nowrap tabular-nums'}>{formatSeen(miss.lastSeen)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
