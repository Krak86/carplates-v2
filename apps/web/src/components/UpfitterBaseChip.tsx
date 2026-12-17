import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { upfitterBase } from '@carplates/shared'

import { useCatalogPath } from '@/hooks/useCatalogPath'

type Props = {
  brand: string | null | undefined
  model: string | null | undefined
}

const CHIP =
  'inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)]/20 px-2 py-0.5 text-xs text-[var(--color-fg)]'

/**
 * "на базі HYUNDAI I30" beside the make/model line of a car re-registered by an upfitter (СКС, АП): the registry
 * names the converter, the chip names the car underneath. Links the base car's catalog page when it has one.
 * Renders nothing for any other car.
 */
export default function UpfitterBaseChip({ brand, model }: Props): ReactNode {
  const { t } = useTranslation()
  const match = upfitterBase(brand, model)
  const path = useCatalogPath(match?.base.brand, match?.base.model)
  if (!match) return null

  const { upfitter, base } = match
  const name = `${base.brand} ${base.model}`
  const label = t('upfitter.basedOn', { name })
  const maker = upfitter.id === 'sks' ? `ТОВ «${upfitter.name}»` : upfitter.name
  const title = [t('upfitter.hint', { name: maker }), upfitter.site].filter(Boolean).join('\n')

  if (!path) {
    return (
      <span title={title} className={CHIP}>
        {label}
      </span>
    )
  }
  return (
    <Link
      to={path}
      title={title}
      className={`${CHIP} transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]`}
    >
      {label}
    </Link>
  )
}
