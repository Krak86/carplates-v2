import type { ReactNode } from 'react'
import { catalogPath, upfitterBase } from '@carplates/shared'
import type { CatalogModel } from '@carplates/shared'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

type Props = {
  model: Pick<CatalogModel, 'topBrand' | 'topModel' | 'base'>
}

/**
 * "на базі Hyundai i30" under the title of an upfitter model page (`/cars/sks/rds`): a link to the base page, plain text
 * (the registry spelling) when the base has no page (`base: null`). Renders nothing for any other model (`base` absent).
 */
export default function CatalogBaseLine({ model }: Props): ReactNode {
  const { t } = useTranslation()
  const { base } = model
  if (base === undefined) return null

  if (base) {
    return (
      <p className="mb-2 text-base">
        <Link to={catalogPath(base.make, base.model)} className="text-[var(--color-primary)] underline">
          {t('upfitter.basedOn', { name: base.name })}
        </Link>
      </p>
    )
  }
  const hit = upfitterBase(model.topBrand, model.topModel)
  if (!hit) return null
  return (
    <p className="mb-2 text-base text-[var(--color-muted)]">
      {t('upfitter.basedOn', { name: `${hit.base.brand} ${hit.base.model}` })}
    </p>
  )
}
