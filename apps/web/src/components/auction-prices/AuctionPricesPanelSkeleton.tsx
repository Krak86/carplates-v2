import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Card from '@/components/ui/Card'
import Skeleton from '@/components/ui/Skeleton'

type Props = {
  /** Laid over the loaded panel and fading out, instead of standing in for it. */
  leaving?: boolean
}

const TABLE_ROWS = 5
const TOP_ROWS = 8

/** Placeholder of `AuctionPricesPanel` with the same rhythm as the real card (title, summary, age table, top models). */
export default function AuctionPricesPanelSkeleton({ leaving }: Props): ReactNode {
  const { t } = useTranslation()

  return (
    <div
      className={leaving ? 'animate-skeleton-out absolute inset-0 overflow-hidden' : 'mb-6'}
      {...(leaving
        ? { 'aria-hidden': true }
        : { role: 'status', 'aria-busy': true, 'aria-label': t('result.loading') })}
    >
      <Card className="h-full">
        <Skeleton className="mb-2 h-6 w-2/3" />
        <Skeleton className="mb-4 h-5 w-11/12" />
        <div className="space-y-2.5">
          {Array.from({ length: TABLE_ROWS }, (_, i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
        <Skeleton className="mt-5 mb-2 h-4 w-1/3" />
        <div className="space-y-2.5">
          {Array.from({ length: TOP_ROWS }, (_, i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
      </Card>
    </div>
  )
}
