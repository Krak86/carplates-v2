import type { ReactNode } from 'react'
import {
  FI_LONGEVITY_MIN_YEARS,
  FI_LONGEVITY_RANK_MIN_N,
  FI_LONGEVITY_YEAR_MIN_N,
  FI_MATURE_AGE,
  FI_OLD_AGE
} from '@carplates/shared'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import BarList from '@/components/charts/BarList'
import InfoPopover from '@/components/InfoPopover'
import Card from '@/components/ui/Card'
import { toIntlLocale } from '@/lib/intl'
import { fiOverviewQuery } from '@/lib/queries'

/**
 * "Longest-living models": the models with the biggest share of cars aged 15-24 among their cars aged 5-24 that are still
 * registered in Finland (Traficom). Counts of what is on the road today, never a survival rate: nobody knows how many were sold.
 */
export default function LongevityPanel(): ReactNode {
  const { t, i18n } = useTranslation()
  const { data } = useQuery(fiOverviewQuery())
  if (!data || data.longest.length === 0) return null

  const locale = toIntlLocale(i18n.language)
  const number = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
  const items = data.longest.map(m => ({
    key: `${m.make}|${m.model}`,
    label: `${m.make} ${m.model}`,
    value: m.share,
    color: 'var(--age-3)',
    display: (
      <>
        {percent.format(m.share)}{' '}
        <span className="text-xs font-normal text-[var(--color-muted)]">{number.format(m.mature)}</span>
      </>
    )
  }))
  const ages = { old: FI_OLD_AGE, mature: FI_MATURE_AGE }

  return (
    <Card className="mb-6">
      <div className="mb-1 flex items-center gap-1.5">
        <h2 className="text-lg font-semibold">{t('stats.longevity.title')}</h2>
        <InfoPopover label={t('stats.longevity.title')} title={t('stats.longevity.title')}>
          <div className="space-y-2 text-sm">
            <p>{t('stats.longevity.info', ages)}</p>
            <p className="text-[var(--color-muted)]">{t('stats.longevity.infoCounts')}</p>
            <p className="text-[var(--color-muted)]">
              {t('stats.longevity.infoRank', {
                years: FI_LONGEVITY_MIN_YEARS,
                perYear: FI_LONGEVITY_YEAR_MIN_N,
                min: number.format(FI_LONGEVITY_RANK_MIN_N),
                models: data.rankedModels
              })}
            </p>
            <p className="text-[var(--color-muted)]">{t('fi.infoCredit')}</p>
          </div>
        </InfoPopover>
      </div>
      <p className="mb-3 text-xs text-[var(--color-muted)]">{t('stats.longevity.subtitle', ages)}</p>
      <BarList items={items} labelClassName="w-40 truncate sm:w-56" valueClassName="w-24" barClassName="h-4" />
      <p className="mt-3 text-xs text-[var(--color-muted)]">{t('stats.longevity.note', { year: data.sourceYear })}</p>
    </Card>
  )
}
