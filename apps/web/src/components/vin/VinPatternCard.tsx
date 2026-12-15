import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { VinPattern } from '@carplates/shared'

import BrandLogo from '@/components/BrandLogo'
import FieldRow from '@/components/FieldRow'
import { getBodyInfo, getFuelIcon, isKnownFuel } from '@/components/ResultCard.helpers'

type Props = {
  pattern: VinPattern
  /** The first 8 characters of the VIN the pattern was learned from. */
  prefix: string
}

/** Below this share of cars with the top fuel + engine size the prefix mixes engines, and the card says so. */
const MIXED_SPEC_SHARE = 0.6

/**
 * "Learned from the registry": make, model, fuel, engine size, body and years of the cars that share this VIN's first 8
 * characters in the Ukrainian registry. For a VIN NHTSA cannot decode; a fleet fact about the prefix, never this car's own data.
 */
export default function VinPatternCard({ pattern: p, prefix }: Props): ReactNode {
  const { t } = useTranslation()
  const body = getBodyInfo(p.body)
  const years = p.yearMin && p.yearMax ? (p.yearMin === p.yearMax ? `${p.yearMin}` : `${p.yearMin}-${p.yearMax}`) : null

  return (
    <div>
      <div className="divide-y divide-[var(--color-border)]">
        <FieldRow
          label={t('vin.pattern.vehicle')}
          value={
            <span className="inline-flex items-center gap-1.5">
              <BrandLogo brand={p.brand} />
              {p.brand} {p.model}
            </span>
          }
        />
        <FieldRow
          label={t('field.fuel')}
          value={
            p.fuel && (
              <span className="inline-flex items-center gap-1.5">
                {isKnownFuel(p.fuel) && <span aria-hidden>{getFuelIcon(p.fuel)}</span>}
                {p.fuel}
              </span>
            )
          }
        />
        <FieldRow
          label={t('field.capacity')}
          value={
            p.capacity && `${p.capacity} ${t('field.unitCc')} (~${(p.capacity / 1000).toFixed(1)} ${t('field.unitL')})`
          }
        />
        <FieldRow label={t('field.power')} value={p.powerKw} />
        <FieldRow
          label={t('field.body')}
          value={
            p.body && (
              <span className="inline-flex items-center gap-1.5">
                {body && <span aria-hidden>{body.icon}</span>}
                {p.body}
              </span>
            )
          }
        />
        <FieldRow label={t('vin.pattern.years')} value={years} />
      </div>
      <p className="mt-2 text-sm text-[var(--color-muted)]">{t('vin.pattern.note', { prefix, n: p.n })}</p>
      {p.specShare < MIXED_SPEC_SHARE && (
        <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">
          {t('vin.pattern.mixed', { percent: Math.round(p.specShare * 100) })}
        </p>
      )}
    </div>
  )
}
