import { useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { catalogPath } from '@carplates/shared'
import type { AuctionSource } from '@carplates/shared'

import AuctionPricesPanelSkeleton from '@/components/auction-prices/AuctionPricesPanelSkeleton'
import AuctionPricesTable from '@/components/auction-prices/AuctionPricesTable'
import { allPriceBand, formatUah, priceBandHasData } from '@/components/auction-prices/helpers'
import { formatAsOf } from '@/components/ownership/helpers'
import Card from '@/components/ui/Card'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { toIntlLocale } from '@/lib/intl'
import { auctionPricesQuery } from '@/lib/queries'

type Props = {
  /** Same source filter as the rest of the page; undefined = both. */
  source?: AuctionSource
}

/**
 * Price-by-age panel of `/auctions`: what sold lots fetched in UAH by age of the car, for every car and for the models with
 * the most sold lots. Online-only; renders nothing offline, while loading or on an error.
 */
export default function AuctionPricesPanel({ source }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const online = useOnlineStatus()
  const query = useQuery({ ...auctionPricesQuery(undefined, undefined, source), enabled: online })
  const data = query.data
  const all = allPriceBand(data?.overall)
  // Set during render (React's "adjust state on change" pattern): true once this mount has shown the skeleton.
  const [sawSkeleton, setSawSkeleton] = useState(false)
  if (query.isLoading && !sawSkeleton) setSawSkeleton(true)

  if (query.isLoading) return <AuctionPricesPanelSkeleton />
  if (!data || !all || !priceBandHasData(all)) return null

  const locale = toIntlLocale(i18n.language)
  return (
    <div className="relative mb-6">
      {/* The skeleton fades out over the content only after a real load; a cached result just fades in. */}
      {sawSkeleton && <AuctionPricesPanelSkeleton leaving />}
      <Card className="animate-fade-in">
        <h2 className="mb-1 text-lg font-semibold">{t('auctionPrices.panel.title')}</h2>
        <p className="mb-3 text-base">
          {t('auctionPrices.panel.summary', {
            median: formatUah(all.median, locale),
            lots: all.lots.toLocaleString(locale),
            date: data.asOf ? formatAsOf(data.asOf, locale) : '-'
          })}
        </p>
        <AuctionPricesTable bands={data.overall} />
        {data.top.length > 0 && (
          <>
            <h3 className="mt-4 mb-1 text-sm font-semibold">{t('auctionPrices.panel.top')}</h3>
            <ul className="divide-y divide-[var(--color-border)]/50 text-sm">
              {data.top.map(m => (
                <li key={`${m.make}/${m.model}`} className="flex items-baseline justify-between gap-3 py-1.5">
                  <Link
                    to={catalogPath(m.make, m.model)}
                    className="min-w-0 truncate text-[var(--color-primary)] underline"
                  >
                    {m.makeName} {m.modelName}
                  </Link>
                  <span className="shrink-0 tabular-nums">
                    {formatUah(m.band.median, locale)}{' '}
                    <span className="text-xs text-[var(--color-muted)]">
                      {t('auctionPrices.panel.lots', { count: m.band.lots })}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-2 text-xs text-[var(--color-muted)]">{t('auctionPrices.note')}</p>
      </Card>
    </div>
  )
}
