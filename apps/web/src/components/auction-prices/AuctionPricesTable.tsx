import type { ReactNode } from 'react'
import type { AuctionPriceBand } from '@carplates/shared'
import { useTranslation } from 'react-i18next'

import { formatUah, priceBandHasData } from '@/components/auction-prices/helpers'
import { bandKey } from '@/components/ownership/helpers'
import { toIntlLocale } from '@/lib/intl'

type Props = {
  bands: readonly AuctionPriceBand[]
}

/** Sale price per age of the car at the sale; a band below the minimum sample says "not enough data" instead of numbers. */
export default function AuctionPricesTable({ bands }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.language)
  const number = new Intl.NumberFormat(locale)

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[26rem] text-left text-sm">
        <caption className="sr-only">{t('auctionPrices.title')}</caption>
        <thead>
          <tr className="border-b border-[var(--color-border)] text-xs text-[var(--color-muted)]">
            <th scope="col" className="py-1.5 pr-3 font-medium">
              {t('auctionPrices.col.age')}
            </th>
            <th scope="col" className="py-1.5 pr-3 text-right font-medium">
              {t('auctionPrices.col.median')}
            </th>
            <th scope="col" className="py-1.5 pr-3 text-right font-medium">
              {t('auctionPrices.col.range')}
            </th>
            <th scope="col" className="py-1.5 text-right font-medium">
              {t('auctionPrices.col.lots')}
            </th>
          </tr>
        </thead>
        <tbody>
          {bands.map(b => (
            <tr key={b.band} className="border-b border-[var(--color-border)]/50 last:border-0">
              <th scope="row" className="py-1.5 pr-3 font-medium">
                {t(`ownership.band.${bandKey(b.band)}`)}
              </th>
              {priceBandHasData(b) ? (
                <>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{formatUah(b.median, locale)}</td>
                  <td className="py-1.5 pr-3 text-right whitespace-nowrap tabular-nums">
                    {formatUah(b.p25, locale)} - {formatUah(b.p75, locale)}
                  </td>
                </>
              ) : (
                <td colSpan={2} className="py-1.5 pr-3 text-right text-[var(--color-muted)]">
                  {t('auctionPrices.notEnough')}
                </td>
              )}
              <td className="py-1.5 text-right text-[var(--color-muted)] tabular-nums">{number.format(b.lots)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
