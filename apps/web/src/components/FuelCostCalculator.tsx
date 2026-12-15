import type { ReactNode } from 'react'
import type { FuelRealWorld } from '@carplates/shared'
import { useTranslation } from 'react-i18next'

import { isPhev, priceKeyFor, totalYearlyCost } from '@/components/RealWorldFuel.helpers'
import { useFuelCostActions } from '@/components/use-fuel-cost-actions'

type Props = { realWorld: FuelRealWorld }

type FieldProps = {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  step?: number
}

function Field({ label, value, onChange, step = 1 }: FieldProps): ReactNode {
  return (
    <label className="flex min-w-0 flex-col gap-0.5 text-xs text-[var(--color-muted)]">
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        value={value ?? ''}
        onChange={e => onChange(e.target.value === '' ? null : Math.max(0, Number(e.target.value)))}
        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-sm text-[var(--color-fg)]"
      />
    </label>
  )
}

/**
 * Yearly fuel cost = real l/100 km (kWh/100 km for a PHEV's electric part) x km per year x price. The site has no price feed,
 * so the prices are the visitor's own; every input is kept in this browser only.
 */
export default function FuelCostCalculator({ realWorld }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const { inputs, update } = useFuelCostActions()
  const priceKey = priceKeyFor(realWorld.fuelCategory)
  const phev = isPhev(realWorld)
  const total = totalYearlyCost(realWorld, inputs)
  const locale = i18n.language === 'ua' ? 'uk' : i18n.language

  if (realWorld.rwL100P50 == null) return null

  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
      <p className="text-sm font-medium">{t('fuelReal.cost.title')}</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Field label={t('fuelReal.cost.km')} value={inputs.km} onChange={km => update({ km })} step={500} />
        <Field
          label={t('fuelReal.cost.price')}
          value={inputs[priceKey]}
          onChange={value => update({ [priceKey]: value })}
          step={0.5}
        />
        {phev && (
          <Field label={t('fuelReal.cost.priceKwh')} value={inputs.kwh} onChange={kwh => update({ kwh })} step={0.5} />
        )}
      </div>
      <p className="mt-2 text-sm" aria-live="polite">
        {total == null ? (
          <span className="text-[var(--color-muted)]">{t('fuelReal.cost.empty')}</span>
        ) : (
          <span className="font-semibold">
            {t('fuelReal.cost.result', { sum: Math.round(total).toLocaleString(locale) })}
          </span>
        )}
      </p>
      <p className="mt-1 text-xs text-[var(--color-muted)]">{t('fuelReal.cost.note')}</p>
    </div>
  )
}
