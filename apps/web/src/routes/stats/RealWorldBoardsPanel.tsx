import { useState } from 'react'
import type { ReactNode } from 'react'
import type { FuelRealModelRow } from '@carplates/shared'
import { FUEL_REAL_BOARD_MIN_N } from '@carplates/shared'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import BarList from '@/components/charts/BarList'
import InfoPopover from '@/components/InfoPopover'
import { decimal, formatGap, yearRange } from '@/components/RealWorldFuel.helpers'
import Card from '@/components/ui/Card'
import { cn } from '@/lib/cn'
import { toIntlLocale } from '@/lib/intl'
import { fuelRealOverviewQuery } from '@/lib/queries'

const FUELS = ['petrol', 'diesel'] as const
type BoardFuel = (typeof FUELS)[number]
const DEFAULT_FUEL: BoardFuel = 'petrol'

type ListProps = { title: string; models: readonly FuelRealModelRow[]; color: string; locale: string }

function BoardList({ title, models, color, locale }: ListProps): ReactNode {
  const { t } = useTranslation()
  const items = models.map(m => ({
    key: `${m.make}|${m.model}|${m.powertrain}`,
    label: m.powertrain === 'hev' ? `${m.make} ${m.model} (${t('fuelReal.pt.hev')})` : `${m.make} ${m.model}`,
    value: m.rwL100P50 ?? 0,
    color,
    display: (
      <>
        {decimal(m.rwL100P50 ?? 0, locale)}{' '}
        {m.gapPctP50 != null && (
          <span className="text-xs font-normal text-[var(--color-muted)]">{formatGap(m.gapPctP50)} %</span>
        )}
      </>
    )
  }))
  return (
    <Card>
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <BarList items={items} labelClassName="w-40 truncate sm:w-52" valueClassName="w-24" barClassName="h-4" />
    </Card>
  )
}

/**
 * "Most / least thirsty in real use": passenger-car models ranked by the EU OBFCM median consumption, petrol or diesel, plug-in
 * hybrids left out. Next to each figure the gap to the official label. Renders nothing before the OBFCM table is loaded.
 */
export default function RealWorldBoardsPanel(): ReactNode {
  const { t, i18n } = useTranslation()
  const [fuel, setFuel] = useState<BoardFuel>(DEFAULT_FUEL)
  const { data } = useQuery(fuelRealOverviewQuery())
  if (!data || data.rankedModels === 0) return null

  const locale = toIntlLocale(i18n.language)
  const fuels = FUELS.filter(f => data.boards[f].thirsty.length > 0)
  const board = data.boards[fuel]
  const range = yearRange(data.yearFrom, data.yearTo)

  return (
    <div className="mb-6">
      <div role="group" aria-label={t('stats.rw.fuelAria')} className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-sm font-semibold">{t('stats.rw.title')}</span>
        {fuels.map(f => (
          <button
            key={f}
            type="button"
            aria-pressed={f === fuel}
            onClick={() => setFuel(f)}
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-xs',
              f === fuel ? 'border-primary bg-primary text-primary-fg' : 'border-border text-fg'
            )}
          >
            {t(`fuelReal.fuel.${f}`)}
          </button>
        ))}
        <InfoPopover label={t('stats.rw.title')} title={t('stats.rw.title')}>
          <div className="space-y-2 text-sm">
            <p>{t('stats.rw.info', { range })}</p>
            <p className="text-[var(--color-muted)]">{t('stats.rw.infoRank', { min: FUEL_REAL_BOARD_MIN_N })}</p>
            <p className="text-[var(--color-muted)]">{t('fuelReal.infoWeighted')}</p>
            <p className="text-[var(--color-muted)]">{t('fuelReal.infoCredit')}</p>
          </div>
        </InfoPopover>
      </div>

      <div key={fuel} className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <BoardList title={t('stats.rw.thirsty')} models={board.thirsty} color="var(--age-4)" locale={locale} />
        <BoardList title={t('stats.rw.frugal')} models={board.frugal} color="var(--age-1)" locale={locale} />
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted)]">{t('stats.rw.note', { range })}</p>
    </div>
  )
}
