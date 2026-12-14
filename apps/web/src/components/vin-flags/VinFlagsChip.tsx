import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { VinFlag } from '@carplates/shared'

type Props = {
  flags: readonly VinFlag[] | null | undefined
}

/**
 * Amber "Attention" chip on a result card when the registry data of this VIN is inconsistent (`vinFlags` of the plate / VIN
 * response). The tooltip names each fact; it is never a verdict (a typo, a rebadge or a re-registration can cause any of them).
 * Renders nothing without flags, also for an old payload.
 */
export default function VinFlagsChip({ flags }: Props): ReactNode {
  const { t } = useTranslation()
  if (!flags || flags.length === 0) return null

  const title = [...flags.map(f => t(`vinFlags.${f}`)), t('vinFlags.chipTitle')].join('\n')
  return (
    <span
      title={title}
      className="inline-flex animate-chip-in items-center gap-1 rounded-full border border-amber-500 bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300"
    >
      <span aria-hidden>⚠️</span>
      {t('vinFlags.chip')}
    </span>
  )
}
