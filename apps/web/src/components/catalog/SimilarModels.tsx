import type { ReactNode } from 'react'
import { catalogPath } from '@carplates/shared'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import Card from '@/components/ui/Card'
import { toSemanticLang } from '@/components/semantic/helpers'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { similarModelsQuery } from '@/lib/queries'

type Props = {
  /** Catalog slugs of the model page. */
  make: string
  model: string
}

const CHIP =
  'inline-flex items-center rounded-full border border-[var(--color-border)] px-3 py-1 text-sm transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'

/**
 * "Similar models": the nearest catalog models in the vector index (only models with a page). Online-only and decorative, so
 * offline, while loading, on an error and with no neighbours it renders nothing (no empty card on the page).
 */
export default function SimilarModels({ make, model }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const online = useOnlineStatus()
  const query = useQuery({ ...similarModelsQuery(make, model, toSemanticLang(i18n.language)), enabled: online })
  const models = query.data?.models ?? []
  if (models.length === 0) return null

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">{t('catalog.similar.title')}</h2>
      <p className="mb-2 text-sm text-[var(--color-muted)]">{t('catalog.similar.hint')}</p>
      <ul className="flex flex-wrap gap-2">
        {models.map(m => (
          <li key={`${m.make}/${m.model}`}>
            <Link to={catalogPath(m.make, m.model)} className={CHIP}>
              {m.title}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
