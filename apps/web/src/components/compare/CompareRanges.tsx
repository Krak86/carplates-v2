import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { CO2_BAND_COLOR } from '@/components/CO2Badge.helpers'
import { cn } from '@/lib/cn'
import { toIntlLocale } from '@/lib/intl'

import CompareMirrorHead, { SideNames } from './CompareMirrorHead'
import CompareSectionHeading from './CompareSectionHeading'
import { CO2_SCALE_LIMITS } from './extras'
import type { Co2Marks, FitRow, RangeRow, StarRow } from './extras'
import { SIDE_ALIGN, sideEdge } from './mirror'
import { SIDE_COLOR } from './visuals'

type Names = readonly [string, string]

const CO2_BANDS = ['green', 'yellow', 'orange', 'red'] as const
const FIT_ICON = { comfortable: '✅', tight: '⚠️', no: '⛔' } as const
const SIDES = [0, 1] as const

/** Typical value and spread of the RDW measures both cars have, car A against car B. */
export function Ranges({ items, names }: { items: readonly RangeRow[]; names: Names }): ReactNode {
  const { t, i18n } = useTranslation()
  if (items.length === 0) return null
  const locale = toIntlLocale(i18n.language)
  const num = (d: RangeRow, v: number): string =>
    v.toLocaleString(locale, { minimumFractionDigits: d.decimals, maximumFractionDigits: d.decimals })

  return (
    <section aria-labelledby="compare-ranges">
      <CompareSectionHeading section="ranges" title={t('compare.ranges.title')} />
      <p className="mb-3 text-sm text-[var(--color-muted)]">{t('compare.ranges.note')}</p>
      <SideNames names={names} />
      <ul>
        {items.map(d => {
          const top = Math.max(d.ranges[0].median, d.ranges[1].median)
          return (
            <li key={d.key} className="border-b border-[var(--color-border)]/50 py-2 last:border-b-0">
              <div className="text-center text-sm text-[var(--color-muted)]">
                {t(d.labelKey)}
                {d.smallSample && (
                  <span role="img" aria-label={t('compare.smallSample')} title={t('compare.smallSample')}>
                    {' '}
                    ⚠️
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2">
                {SIDES.map(side => {
                  const r = d.ranges[side]
                  return (
                    <div key={side} className={SIDE_ALIGN[side]} style={sideEdge(side)}>
                      <span className="sr-only">{names[side]}: </span>
                      <div className="text-lg font-semibold">
                        {num(d, r.median)} {t(d.unitKey)}
                      </div>
                      <div className="text-sm text-[var(--color-muted)]">
                        {t('compare.ranges.span', { min: num(d, r.min), max: num(d, r.max) })}
                      </div>
                      <div className={cn('mt-1 flex', side === 0 && 'justify-end')} aria-hidden>
                        <div
                          className={cn('h-2.5', side === 0 ? 'rounded-l-sm' : 'rounded-r-sm')}
                          style={{ width: `${top > 0 ? (r.median / top) * 100 : 0}%`, background: SIDE_COLOR[side] }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The result card's green / yellow / orange / red CO2 scale with one car's marker. */
function Co2Scale({ value, max }: { value: number; max: number }): ReactNode {
  return (
    <div className="relative mt-1 pb-4" aria-hidden>
      <div className="flex h-2.5 overflow-hidden rounded-full">
        {CO2_BANDS.map((band, i) => {
          const from = i === 0 ? 0 : (CO2_SCALE_LIMITS[i - 1] ?? 0)
          const to = CO2_SCALE_LIMITS[i] ?? max
          return <div key={band} style={{ width: `${((to - from) / max) * 100}%`, background: CO2_BAND_COLOR[band] }} />
        })}
      </div>
      <div
        className="absolute bottom-0 -translate-x-1/2 text-xs"
        style={{ left: `${(Math.min(value, max) / max) * 100}%` }}
      >
        ▲
      </div>
    </div>
  )
}

/** Star scores and CO2 of both cars, mirrored around the measure names. */
export function SafetyAndCo2({
  stars,
  co2,
  names
}: {
  stars: readonly StarRow[]
  co2: Co2Marks | null
  names: Names
}): ReactNode {
  const { t, i18n } = useTranslation()
  if (stars.length === 0 && !co2) return null
  const locale = toIntlLocale(i18n.language)
  const starText = (value: number | null): string => {
    if (value === null) return '-'
    const full = Math.round(value)
    return `${'★'.repeat(full)}${'☆'.repeat(5 - full)} ${value.toLocaleString(locale, { maximumFractionDigits: 1 })}`
  }

  return (
    <section aria-labelledby="compare-safety">
      <CompareSectionHeading section="safety" title={t('compare.safety.title')} />
      <table className="w-full table-fixed border-collapse text-base">
        <caption className="sr-only">{t('compare.safety.title')}</caption>
        <CompareMirrorHead names={names} middle={t('compare.column.measure')} />
        <tbody>
          {stars.map(row => (
            <tr key={row.id} className="border-b border-[var(--color-border)]/50">
              <td className={cn('py-1.5', SIDE_ALIGN[0])} style={sideEdge(0)}>
                {starText(row.stars[0])}
              </td>
              <th scope="row" className="px-2 py-1.5 text-center font-normal text-[var(--color-muted)]">
                {t(`compare.safety.${row.id}`)}
              </th>
              <td className={cn('py-1.5', SIDE_ALIGN[1])} style={sideEdge(1)}>
                {starText(row.stars[1])}
              </td>
            </tr>
          ))}
          {co2 && (
            <tr>
              {SIDES.map(side => {
                const v = co2.values[side]
                const cell = (
                  <td key={side} className={cn('py-1.5 align-top', SIDE_ALIGN[side])} style={sideEdge(side)}>
                    <span className="font-semibold">{v === null ? '-' : `${Math.round(v)} ${t('rdw.unitCo2')}`}</span>
                    {v !== null && <Co2Scale value={v} max={co2.max} />}
                  </td>
                )
                return side === 0
                  ? [
                      cell,
                      <th
                        key="label"
                        scope="row"
                        className="px-2 py-1.5 text-center align-top text-sm font-normal text-[var(--color-muted)]"
                      >
                        {t('compare.co2.title')}
                      </th>
                    ]
                  : cell
              })}
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}

/** Does each car fit the reference places: the verdicts of "Size & parking", car A against car B. */
export function FitVerdicts({ rows, names }: { rows: readonly FitRow[]; names: Names }): ReactNode {
  const { t } = useTranslation()
  if (rows.length === 0) return null

  return (
    <section aria-labelledby="compare-fit">
      <CompareSectionHeading section="fit" title={t('compare.fit.title')} />
      <p className="mb-2 text-sm text-[var(--color-muted)]">{t('compare.fit.note')}</p>
      <table className="w-full table-fixed border-collapse text-base">
        <caption className="sr-only">{t('compare.fit.title')}</caption>
        <CompareMirrorHead names={names} middle={t('compare.column.measure')} />
        <tbody>
          {rows.map(row => {
            const cell = (side: 0 | 1): ReactNode => {
              const v = row.verdicts[side]
              return (
                <td className={cn('py-1.5', SIDE_ALIGN[side])} style={sideEdge(side)}>
                  {v ? (
                    <>
                      <span aria-hidden>{FIT_ICON[v]} </span>
                      {t(`size.verdict.${v}`)}
                    </>
                  ) : (
                    '-'
                  )}
                </td>
              )
            }
            return (
              <tr key={`${row.kind}-${row.id}`} className="border-b border-[var(--color-border)]/50">
                {cell(0)}
                <th scope="row" className="px-2 py-1.5 text-center font-normal text-[var(--color-muted)]">
                  {t(`size.${row.kind === 'bay' ? 'bay' : 'garage'}.${row.id}`)}
                </th>
                {cell(1)}
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
