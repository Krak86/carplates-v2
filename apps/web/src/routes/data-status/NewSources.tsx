import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Card from '@/components/ui/Card'
import { DATASETS } from '@/routes/data-status/datasets'
import { newSources } from '@/routes/data-status/helpers'

/** Sources added this and the previous calendar week; renders nothing when there are none. */
export default function NewSources(): ReactNode {
  const { t } = useTranslation()
  const { thisWeek, lastWeek } = newSources(DATASETS)
  if (thisWeek.length + lastWeek.length === 0) return null

  return (
    <Card id="new-sources" className="scroll-mt-20 space-y-2">
      <h2 className="text-lg font-semibold">{t('dataStatus.newSources')}</h2>
      {[
        { key: 'thisWeek', list: thisWeek },
        { key: 'lastWeek', list: lastWeek }
      ]
        .filter(g => g.list.length > 0)
        .map(g => (
          <div key={g.key}>
            <h3 className="text-sm font-medium text-muted">
              {t(`dataStatus.newSources.${g.key}`)} ({g.list.length})
            </h3>
            <ul className="text-sm">
              {g.list.map(dataset => (
                <li key={dataset.id}>
                  <a href={`#dataset-${dataset.id}`} className="hover:text-primary">
                    {dataset.name}
                  </a>
                  <span className="text-muted"> · {dataset.addedOn}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </Card>
  )
}
