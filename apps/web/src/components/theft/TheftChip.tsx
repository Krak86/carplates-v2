import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { theftChipApplies, theftRatio } from '@carplates/shared'

import { formatDay, formatPer10k, formatRatio } from '@/components/theft/helpers'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { toIntlLocale } from '@/lib/intl'
import { catalogLookupQuery, theftQuery } from '@/lib/queries'

type Props = {
  brand: string | null | undefined
  model: string | null | undefined
}

/**
 * Amber chip on a result card when the car's catalog model is on the police wanted list at least `THEFT_CHIP_RATIO` times as often as
 * the average (per registered car, minimum sample applied). Amber, not red: it describes the model, never this car. Online-only.
 */
export default function TheftChip({ brand, model }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const online = useOnlineStatus()
  const lookup = useQuery({ ...catalogLookupQuery(brand ?? '', model ?? ''), enabled: online && !!brand && !!model })
  const page = lookup.data?.page
  const theft = useQuery({ ...theftQuery(page?.make ?? '', page?.model ?? ''), enabled: online && !!page })
  const data = theft.data
  if (!data?.model || !theftChipApplies(data.model, data.overall)) return null

  const locale = toIntlLocale(i18n.language)
  const ratio = theftRatio(data.model, data.overall) ?? 0
  const title = t('theft.chipTitle', {
    rate: formatPer10k(data.model, locale),
    average: formatPer10k(data.overall, locale),
    date: data.asOf ? formatDay(data.asOf, locale) : '-'
  })
  return (
    <span
      title={title}
      className="inline-flex animate-chip-in items-center gap-1 rounded-full border border-amber-500 bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300"
    >
      <span aria-hidden>📈</span>
      {t('theft.chip', { ratio: formatRatio(ratio, locale) })}
    </span>
  )
}
