import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import AuctionPricesTable from '@/components/auction-prices/AuctionPricesTable'
import { allPriceBand, formatUah, priceBandHasData } from '@/components/auction-prices/helpers'
import { formatAsOf } from '@/components/ownership/helpers'
import Card from '@/components/ui/Card'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { toIntlLocale } from '@/lib/intl'
import { auctionPricesQuery } from '@/lib/queries'

type Props = {
  /** Catalog slugs of the model page. */
  make: string
  model: string
}

/**
 * "What it fetched at forced sales" block of `/cars/:make/:model`: sale prices of SETAM and Prozorro.Sale lots in UAH by age of
 * the car (`/api/auctions/prices`). Online-only; renders nothing offline, while loading, on an error, or when the model has
 * fewer sold lots than the minimum (a thin model shows no card rather than a "not enough data" one).
 */
export default function AuctionPricesBlock({ make, model }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const online = useOnlineStatus()
  const query = useQuery({ ...auctionPricesQuery(make, model), enabled: online })
  const bands = query.data?.model ?? []
  const all = allPriceBand(bands)
  if (!query.data || !all || !priceBandHasData(all)) return null

  const locale = toIntlLocale(i18n.language)
  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">{t('auctionPrices.title')}</h2>
      <p className="mb-3 text-base">
        {t('auctionPrices.summary', {
          median: formatUah(all.median, locale),
          lots: all.lots.toLocaleString(locale),
          date: query.data.asOf ? formatAsOf(query.data.asOf, locale) : '-'
        })}
      </p>
      <AuctionPricesTable bands={bands} />
      <p className="mt-2 text-xs text-[var(--color-muted)]">{t('auctionPrices.note')}</p>
    </Card>
  )
}
