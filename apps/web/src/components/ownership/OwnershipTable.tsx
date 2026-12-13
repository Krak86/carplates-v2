import type { ReactNode } from 'react'
import type { OwnershipBand } from '@carplates/shared'
import { useTranslation } from 'react-i18next'

import { bandHasData, bandKey, flipShare } from '@/components/ownership/helpers'
import { useHoldingText } from '@/components/ownership/use-holding-text'
import { toIntlLocale } from '@/lib/intl'

type Props = {
  bands: readonly OwnershipBand[]
}

/** Holding time per age band at purchase; a band below the minimum sample says "not enough data" instead of numbers. */
export default function OwnershipTable({ bands }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const holding = useHoldingText()
  const locale = toIntlLocale(i18n.language)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
  const number = new Intl.NumberFormat(locale)

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <caption className="sr-only">{t('ownership.title')}</caption>
        <thead>
          <tr className="border-b border-[var(--color-border)] text-xs text-[var(--color-muted)]">
            <th scope="col" className="py-1.5 pr-3 font-medium">
              {t('ownership.col.age')}
            </th>
            <th scope="col" className="py-1.5 pr-3 text-right font-medium">
              {t('ownership.col.median')}
            </th>
            <th scope="col" className="py-1.5 pr-3 text-right font-medium">
              {t('ownership.col.range')}
            </th>
            <th scope="col" className="py-1.5 pr-3 text-right font-medium">
              {t('ownership.col.oneYear')}
            </th>
            <th scope="col" className="py-1.5 pr-3 text-right font-medium">
              {t('ownership.col.owners')}
            </th>
            <th scope="col" className="py-1.5 text-right font-medium">
              {t('ownership.col.tenures')}
            </th>
          </tr>
        </thead>
        <tbody>
          {bands.map(b => (
            <tr key={b.band} className="border-b border-[var(--color-border)]/50 last:border-0">
              <th scope="row" className="py-1.5 pr-3 font-medium">
                {t(`ownership.band.${bandKey(b.band)}`)}
              </th>
              {bandHasData(b) ? (
                <>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{holding(b.medianDays)}</td>
                  <td className="py-1.5 pr-3 text-right whitespace-nowrap tabular-nums">
                    {holding(b.p25Days)} - {holding(b.p75Days)}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{percent.format(flipShare(b))}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{number.format(b.avgOwners)}</td>
                </>
              ) : (
                <td colSpan={4} className="py-1.5 pr-3 text-right text-[var(--color-muted)]">
                  {t('ownership.notEnough')}
                </td>
              )}
              <td className="py-1.5 text-right text-[var(--color-muted)] tabular-nums">{number.format(b.tenures)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
