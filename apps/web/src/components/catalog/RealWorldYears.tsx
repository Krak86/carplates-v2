import { useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import InfoPopover from '@/components/InfoPopover'
import { decimal, formatGap, groupLabel } from '@/components/RealWorldFuel.helpers'
import SectionHeader from '@/components/SectionHeader'
import { cn } from '@/lib/cn'
import { fuelRealYearsQuery } from '@/lib/queries'

type Props = {
  /** Raw registry spelling of the model (what every model-level section is asked with). */
  brand: string
  model: string
}

/**
 * Catalog block: the EU OBFCM real-world consumption of the model for each registration year (the data only has 2021-2023)
 * and fuel / powertrain, next to the official figure. A plug-in hybrid shows litres, kWh and the electric share but no gap.
 * Renders nothing on a miss (the model is not in OBFCM, or an electric-only car).
 */
export default function RealWorldYears({ brand, model }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(true)
  const { data } = useQuery(fuelRealYearsQuery(brand, model))
  const rows = (data?.rows ?? []).filter(r => r.rwL100P50 != null || r.rwKwh100P50 != null)
  if (rows.length === 0) return null

  const locale = i18n.language === 'ua' ? 'uk' : i18n.language
  const title = t('fuelReal.yearsTitle')

  return (
    <div className="mt-3 border-t border-[var(--color-border)] pt-3">
      <SectionHeader
        icon="⛽"
        title={title}
        info={
          <InfoPopover label={title} title={title}>
            <div className="space-y-2 text-sm">
              <p>{t('fuelReal.info')}</p>
              <p className="text-[var(--color-muted)]">{t('fuelReal.infoYears')}</p>
              <p className="text-[var(--color-muted)]">{t('fuelReal.infoPhev')}</p>
              <p className="text-[var(--color-muted)]">{t('fuelReal.infoCredit')}</p>
            </div>
          </InfoPopover>
        }
        open={open}
        onToggle={() => setOpen(v => !v)}
        showLabel={t('fuelReal.yearsShow')}
        hideLabel={t('fuelReal.yearsHide')}
      />

      <div
        aria-hidden={!open}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows] duration-300 ease-in-out',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        )}
      >
        <div className="overflow-hidden">
          <div className="mt-2 overflow-x-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <caption className="sr-only">{title}</caption>
              <thead className="text-xs text-[var(--color-muted)]">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t('fuelReal.colYear')}
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t('fuelReal.colFuel')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t('fuelReal.colReal')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t('fuelReal.colOfficial')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t('fuelReal.colGap')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t('fuelReal.colCars')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {rows.map(r => (
                  <tr key={`${r.year}-${r.fuelCategory}-${r.powertrain}`}>
                    <th scope="row" className="px-3 py-2 font-medium tabular-nums">
                      {r.year}
                    </th>
                    <td className="px-3 py-2">{groupLabel(t, r.fuelCategory, r.powertrain)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {r.rwL100P50 != null && (
                        <div>
                          <span className="font-semibold">{decimal(r.rwL100P50, locale)}</span> {t('co2.unitL100')}
                        </div>
                      )}
                      {r.powertrain === 'phev' && r.rwKwh100P50 != null && (
                        <div>
                          <span className="font-semibold">{decimal(r.rwKwh100P50, locale)}</span> {t('co2.unitKwh100')}
                        </div>
                      )}
                      {r.powertrain === 'phev' && r.edsPctP50 != null && (
                        <div className="text-xs text-[var(--color-muted)]">
                          {t('fuelReal.electricShare', { pct: Math.round(r.edsPctP50) })}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right text-[var(--color-muted)] tabular-nums">
                      {r.officialL100P50 != null ? decimal(r.officialL100P50, locale) : '-'}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {r.gapPctP50 != null ? `${formatGap(r.gapPctP50)} %` : '-'}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {r.n.toLocaleString(locale)}
                      {r.small && (
                        <span title={t('fuelReal.small', { n: r.n })} aria-label={t('fuelReal.small', { n: r.n })}>
                          {' '}
                          ⚠️
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-xs text-[var(--color-muted)]">{t('fuelReal.yearsNote')}</p>
        </div>
      </div>
    </div>
  )
}
