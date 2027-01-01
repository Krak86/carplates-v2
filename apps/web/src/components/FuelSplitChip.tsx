import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import ChipChevronButton from '@/components/ChipChevronButton'
import InfoPopover from '@/components/InfoPopover'
import { formatRange } from '@/components/FuelSplitChip.helpers'
import { fuelEconomyQuery } from '@/lib/queries'

type Props = {
  brand: string | null
  model: string | null
  year: number | null
  fuel: string | null | undefined
  capacity: number | null | undefined
  /** Opens the Emissions section; no chevron where the page has no such jump. */
  onOpenSection?: () => void
}

/**
 * City / highway consumption of similar cars (EPA figures, same fuel and engine size). Shares the Emissions section's
 * query; renders nothing when no reference car matches closely enough.
 */
export default function FuelSplitChip({ brand, model, year, fuel, capacity, onOpenSection }: Props): ReactNode {
  const { t } = useTranslation()
  const result = useQuery({
    ...fuelEconomyQuery({ make: brand ?? '', model: model ?? '', year: year ?? 0, fuel, capacity }),
    enabled: Boolean(brand && model && year && fuel && capacity)
  })
  const split = result.data?.cityHighway
  if (!split) return null

  const label = t('fuelSplit.chip', {
    city: formatRange(split.cityMin, split.cityMax),
    highway: formatRange(split.highwayMin, split.highwayMax)
  })

  return (
    <span className="inline-flex animate-chip-in items-center gap-1 rounded-full border chip-tone py-0.5 pr-1 pl-2 text-xs text-[var(--color-fg)] chip-market">
      <span aria-hidden>⛽</span>
      {label}
      <InfoPopover label={label} title={t('fuelSplit.title')}>
        <p>{t('fuelSplit.info', { matches: split.matches, year: split.modelYear })}</p>
      </InfoPopover>
      {onOpenSection && (
        <ChipChevronButton
          label={t('co2.show')}
          onClick={onOpenSection}
          onWarm={() => void import('@/components/FuelEconomy')}
        />
      )}
    </span>
  )
}
