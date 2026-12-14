import DataFreshness from '@/components/DataFreshness'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AUCTIONS_DATASET_URL, PROZORRO_SALE_URL, SETAM_URL } from '@carplates/shared'
import type { Currency } from '@carplates/shared'

import AuctionPricesPanel from '@/components/auction-prices/AuctionPricesPanel'
import PageSources from '@/components/PageSources'
import ReadGuideLink from '@/components/ReadGuideLink'
import RelatedPages from '@/components/RelatedPages'
import Card from '@/components/ui/Card'
import AuctionCurrency from '@/components/ua-auctions/AuctionCurrency'
import InfoPopover from '@/components/InfoPopover'
import { formatPrice, formatPriceCompact } from '@/components/ua-auctions/helpers'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cn } from '@/lib/cn'
import { toIntlLocale } from '@/lib/intl'
import { auctionStatsQuery, fxQuery } from '@/lib/queries'
import { AUCTIONS_GUIDE_PATH } from '@/routes/read/links'
import StatsSkeleton from '@/routes/stats/StatsSkeleton'
import AuctionsBreakdown from '@/routes/auctions/AuctionsBreakdown'
import AuctionsLotList from '@/routes/auctions/AuctionsLotList'
import AuctionsNewLots from '@/routes/auctions/AuctionsNewLots'
import { dimensionRows, formatDelta } from '@/routes/auctions/helpers'
import { AUCTION_DIMENSIONS, AUCTION_DIMENSION_ICONS } from '@/routes/auctions/types'
import type { FilterableDimension } from '@/routes/auctions/types'
import { useAuctionFilters } from '@/routes/auctions/use-auction-filters'
import ExternalLink from '@/components/ExternalLink'

const TAB_ON = 'border-transparent bg-[var(--color-primary)] text-[var(--color-primary-fg)]'
const TAB_OFF =
  'border-[var(--color-border)]/50 bg-[var(--color-surface)]/50 text-[var(--color-muted)] hover:border-[var(--color-border)] hover:bg-[var(--color-surface)] hover:text-[var(--color-fg)]'
const LINK_CLASS = 'text-[var(--color-primary)] underline'

// Lazy-loaded (see App.tsx).
export default function AuctionsRoute(): ReactNode {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.language)
  const online = useOnlineStatus()
  const stats = useQuery(auctionStatsQuery())
  const fx = useQuery(fxQuery()).data ?? null
  const { query, dimension, setParams, reset } = useAuctionFilters()
  const [currency, setCurrency] = useState<Currency>('UAH')

  const data = stats.data
  const summary = data?.summary
  const numberFormat = new Intl.NumberFormat(locale)

  // A long sum (nine figures) overflows a tile: show it abbreviated and keep the exact value behind a "?".
  const priceCard = (label: string, uah: number | null): { label: string; value: string; full?: string } => {
    const full = formatPrice(uah, currency, fx, locale)
    if (!full) return { label, value: '-' }
    const short = formatPriceCompact(uah, currency, fx, locale)
    return full.length > 11 && short ? { label, value: short, full } : { label, value: full }
  }

  const cards = summary
    ? [
        { label: t('auctions.page.card.lots'), value: numberFormat.format(summary.lots) },
        { label: t('auctions.page.card.sold'), value: numberFormat.format(summary.sold) },
        {
          label: t('auctions.page.card.soldShare'),
          value: summary.lots > 0 ? `${Math.round((summary.sold / summary.lots) * 100)}%` : '-'
        },
        { label: t('auctions.page.card.open'), value: numberFormat.format(summary.open) },
        { label: t('auctions.page.card.avgDelta'), value: formatDelta(summary.avgDeltaPercent, locale) },
        priceCard(t('auctions.page.card.medianSale'), summary.medianSale),
        priceCard(t('auctions.page.card.totalSale'), summary.totalSale),
        {
          label: t('auctions.page.card.relisted'),
          value: summary.relistedProceedings == null ? '-' : numberFormat.format(summary.relistedProceedings)
        }
      ]
    : []

  // `/auctions#auction-lots` (e.g. from the catalog) lands on the lot list; it only exists once the stats have loaded, and
  // Layout's scroll-to-top on navigation runs first, so scroll on the next frame.
  const hasData = !!data
  useEffect(() => {
    if (!hasData || window.location.hash !== '#auction-lots') return
    const id = requestAnimationFrame(() => {
      document.getElementById('auction-lots')?.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(id)
  }, [hasData])

  // A breakdown row opens the lot list filtered to that region / make.
  const handlePick = (dim: FilterableDimension, value: string): void => {
    setParams({ [dim]: value })
    document.getElementById('auction-lots')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleShowOpen = (): void => {
    setParams({ outcome: 'open', sort: 'newest', asc: null, status: null })
    document.getElementById('auction-lots')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="inline-block rounded-lg bg-[var(--color-bg)]/85 px-3 py-1.5 text-2xl font-bold backdrop-blur-sm">
          {t('auctions.page.title')}
        </h1>

        {data && (
          <p className="inline-block rounded bg-[var(--color-bg)]/85 px-2 py-1 text-sm text-[var(--color-muted)] backdrop-blur-sm">
            {data.checkedAt
              ? t('uaAuctions.checkedAt', { date: new Date(data.checkedAt).toLocaleString(locale) })
              : t('uaAuctions.neverLoaded')}
          </p>
        )}

        <DataFreshness />
      </div>

      <p className="mb-4 max-w-3xl rounded-lg bg-[var(--color-bg)]/85 px-3 py-2 text-sm backdrop-blur-sm">
        {t('auctions.page.intro')}
      </p>

      <ReadGuideLink guide={AUCTIONS_GUIDE_PATH} className="mt-0 mb-4" />

      {!online && (
        <p className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-sm font-medium text-amber-800 dark:text-amber-300">
          {t('offline.needsConnection')}
        </p>
      )}

      {stats.isPending && stats.fetchStatus !== 'paused' && <StatsSkeleton variant="registry" />}

      {stats.isError && <p className="text-[var(--color-muted)]">{t('result.error')}</p>}

      {data && (
        <>
          <PageSources
            sources={[
              { label: 'data.gov.ua', url: AUCTIONS_DATASET_URL, note: t('pageSources.auctions.dataset') },
              { label: 'SETAM', url: SETAM_URL, note: t('pageSources.auctions.setam') },
              { label: 'Prozorro.Sale', url: PROZORRO_SALE_URL, note: t('pageSources.auctions.prozorro') }
            ]}
          />

          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {cards.map(c => (
              <Card key={c.label}>
                <div className="text-xs text-[var(--color-muted)] uppercase">{c.label}</div>
                <div className="flex items-center gap-1.5 text-xl font-semibold tabular-nums">
                  <span className="min-w-0 truncate">{c.value}</span>
                  {c.full && (
                    <InfoPopover label={c.label} title={c.label}>
                      <p className="text-sm font-semibold tabular-nums">{c.full}</p>
                    </InfoPopover>
                  )}
                </div>
              </Card>
            ))}
          </div>

          <AuctionsNewLots currency={currency} fx={fx} onShowAll={handleShowOpen} />

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1 rounded-lg bg-[var(--color-bg)]/85 p-1 backdrop-blur-sm">
              {AUCTION_DIMENSIONS.map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setParams({ dim: d })}
                  className={cn(
                    'rounded-md border px-3 py-1.5 text-sm transition-colors duration-200',
                    d === dimension ? TAB_ON : TAB_OFF
                  )}
                >
                  <span aria-hidden>{AUCTION_DIMENSION_ICONS[d]}</span> {t(`auctions.page.dimension.${d}`)}
                </button>
              ))}
            </div>

            <AuctionCurrency currency={currency} onChange={setCurrency} fx={fx} />
          </div>

          <div key={dimension} className="mb-2 animate-fade-in">
            <AuctionsBreakdown
              rows={dimensionRows(data, dimension)}
              dimension={dimension}
              currency={currency}
              fx={fx}
              onPick={handlePick}
            />
          </div>

          <p className="mb-8 text-xs text-[var(--color-muted)]">{t('uaAuctions.monthNote')}</p>

          <AuctionPricesPanel />

          <ReadGuideLink guide={AUCTIONS_GUIDE_PATH} href={`${AUCTIONS_GUIDE_PATH}#take`} className="mt-0 mb-4" />

          <Card className="mb-6">
            <h2 id="auction-lots" className="mb-3 scroll-mt-4 text-lg font-semibold">
              {t('auctions.page.lots')}
            </h2>

            <AuctionsLotList
              query={query}
              makes={data.byMake}
              regions={data.byRegion}
              currency={currency}
              fx={fx}
              onChange={setParams}
              onReset={reset}
            />
          </Card>

          <p className="mb-6 text-xs text-[var(--color-muted)]">
            {t('auctions.page.source')}{' '}
            <ExternalLink href={AUCTIONS_DATASET_URL} rel="noopener noreferrer nofollow" className={LINK_CLASS}>
              data.gov.ua
            </ExternalLink>
            {' · '}
            <ExternalLink href={SETAM_URL} rel="noopener noreferrer nofollow" className={LINK_CLASS}>
              SETAM
            </ExternalLink>
            {' · '}
            <ExternalLink href={PROZORRO_SALE_URL} rel="noopener noreferrer nofollow" className={LINK_CLASS}>
              Prozorro.Sale
            </ExternalLink>
          </p>

          <ReadGuideLink guide={AUCTIONS_GUIDE_PATH} href={`${AUCTIONS_GUIDE_PATH}#check`} className="mt-0 mb-6" />

          <RelatedPages page="auctions" />
        </>
      )}
    </div>
  )
}
