import { useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import BarList from '@/components/charts/BarList'
import InfoPopover from '@/components/InfoPopover'
import Card from '@/components/ui/Card'
import { cn } from '@/lib/cn'
import { toIntlLocale } from '@/lib/intl'
import { fiOverviewQuery } from '@/lib/queries'
import { FI_MIX_CLASSES, DEFAULT_FI_MIX_CLASS, fiMixShare, fiMixYears } from '@/routes/fuel/FiFuelMixPanel.helpers'
import type { FiMixClass } from '@/routes/fuel/FiFuelMixPanel.helpers'
import { formatPercent } from '@/routes/fuel/helpers'

/**
 * Context for the Powertrains panel: the share of each first-use year's cars that run on one fuel class in the Finnish
 * register (Traficom), a market a few years ahead on electrification. Renders nothing before the register is loaded.
 */
export default function FiFuelMixPanel(): ReactNode {
  const { t, i18n } = useTranslation()
  const [fuel, setFuel] = useState<FiMixClass>(DEFAULT_FI_MIX_CLASS)
  const { data } = useQuery(fiOverviewQuery())
  if (!data || data.cars === 0) return null

  const years = fiMixYears(data.byYear)
  if (years.length === 0) return null

  const number = new Intl.NumberFormat(toIntlLocale(i18n.language))
  const items = [...years].reverse().map(y => {
    const share = fiMixShare(y, fuel)
    return {
      key: String(y.year),
      label: String(y.year),
      value: share,
      display: (
        <>
          {formatPercent(share)}{' '}
          <span className="text-xs font-normal text-[var(--color-muted)]">
            {t('fuel.cars', { count: number.format(y.n) })}
          </span>
        </>
      )
    }
  })

  return (
    <Card className="mb-6">
      <div className="mb-1 flex flex-wrap items-center gap-1.5">
        <h2 className="mr-1 text-lg font-semibold">{t('fuel.fi.title')}</h2>
        {FI_MIX_CLASSES.map(c => (
          <button
            key={c}
            type="button"
            aria-pressed={c === fuel}
            onClick={() => setFuel(c)}
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-xs',
              c === fuel ? 'border-primary bg-primary text-primary-fg' : 'border-border text-fg'
            )}
          >
            {t(`fuel.fi.class.${c}`)}
          </button>
        ))}
        <InfoPopover label={t('fuel.fi.title')} title={t('fuel.fi.title')}>
          <div className="space-y-2 text-sm">
            <p>{t('fuel.fi.info')}</p>
            <p className="text-[var(--color-muted)]">{t('fuel.fi.infoGroups')}</p>
            <p className="text-[var(--color-muted)]">{t('fi.infoCredit')}</p>
          </div>
        </InfoPopover>
      </div>
      <p className="mb-3 text-xs text-[var(--color-muted)]">
        {t('fuel.fi.subtitle', { date: data.sourceDate, class: t(`fuel.fi.class.${fuel}`) })}
      </p>
      <div key={fuel} className="animate-fade-in">
        <BarList
          items={items}
          labelClassName="w-12"
          valueClassName="w-auto min-w-28 whitespace-nowrap"
          barClassName="h-3"
        />
      </div>
    </Card>
  )
}
