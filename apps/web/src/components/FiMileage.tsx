import { useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import ColumnChart from '@/components/charts/ColumnChart'
import type { ChartColumn } from '@/components/charts/ColumnChart'
import { ageOf, countYears, kmVerdict, labelStep, mileageYears, parseKm, roundKm } from '@/components/FiMileage.helpers'
import InfoPopover from '@/components/InfoPopover'
import { typicalKmSpec } from '@/components/stat-card/helpers'
import StatCardButton from '@/components/stat-card/StatCardButton'
import SectionHeader from '@/components/SectionHeader'
import { cn } from '@/lib/cn'
import { fiStatsQuery } from '@/lib/queries'

type Props = {
  brand: string | null
  model: string | null
  year: number | null
  fuel?: string | null
  kind?: string | null
  /** Start expanded (the catalog page, where the block is the point of the section). */
  defaultOpen?: boolean
}

type Share = { key: string; share: number }

const SHARE_LIMIT = 5

/** Share chips ("White 31 %"), largest first, tiny shares dropped. `name` returns null for a code without a label. */
function ShareRow({
  label,
  items,
  name,
  note
}: {
  label: string
  items: readonly Share[] | null | undefined
  name: (key: string) => string | null
  note?: string
}): ReactNode {
  const shown = (items ?? []).filter(i => i.share >= 0.02).slice(0, SHARE_LIMIT)
  if (shown.length === 0) return null
  return (
    <div className="py-1.5 text-sm">
      <div className="text-[var(--color-muted)]">{label}</div>
      <div className="mt-1 flex flex-wrap gap-1">
        {shown.map(i => (
          <span key={i.key} className="rounded-full border border-[var(--color-border)] px-2 py-0.5 font-medium">
            {name(i.key) ?? i.key} {Math.round(i.share * 100)} %
          </span>
        ))}
      </div>
      {note && <p className="mt-1 text-xs text-[var(--color-muted)]">{note}</p>}
    </div>
  )
}

/** "Seller says N km" against the typical range. The number lives in component state only: never stored or sent. */
function SellerCheck({ p25, p75, locale }: { p25: number; p75: number; locale: string }): ReactNode {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const value = parseKm(text)
  const km = (v: number): string => roundKm(v).toLocaleString(locale)
  return (
    <div className="mt-2 border-t border-[var(--color-border)] pt-2">
      <label className="flex flex-wrap items-center gap-2 text-sm">
        {t('fi.sellerLabel')}
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={11}
          value={text}
          onChange={e => setText(e.target.value)}
          className="w-32 rounded-md border border-[var(--color-border)] bg-transparent px-2 py-1"
        />
      </label>
      <p className="mt-1 text-sm font-medium" role="status">
        {value != null && t(`fi.seller.${kmVerdict(value, p25, p75)}`, { lo: km(p25), hi: km(p75) })}
      </p>
      <p className="text-xs text-[var(--color-muted)]">{t('fi.sellerNote')}</p>
    </div>
  )
}

/**
 * "Mileage" block from the Finnish vehicle register (Traficom, CC BY 4.0): the odometer reading cars of this model and age
 * had at their LAST INSPECTION in Finland (never a current mileage), a mileage-by-age chart and how many cars of each first-use
 * year are still registered (counts, never a survival rate). Renders nothing on a miss.
 */
export default function FiMileage({ brand, model, year, fuel, kind, defaultOpen = false }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(defaultOpen)
  const locale = i18n.language === 'ua' ? 'uk' : i18n.language
  const { data } = useQuery({
    ...fiStatsQuery(brand ?? '', model ?? '', year ?? 0, fuel, kind),
    enabled: !!(brand && model && year)
  })
  const match = data?.match
  if (!match) return null

  const km = (v: number): string => roundKm(v).toLocaleString(locale)
  const mileage = match.mileage
  const age = ageOf(match.year, match.sourceYear)
  const name = `${match.makeName} ${match.modelName}`

  const kmYears = mileageYears(match.byYear)
  const kmColumns: ChartColumn[] = kmYears.map(y => ({
    key: String(y.year),
    label: String(ageOf(y.year, match.sourceYear)),
    value: y.km?.p50 ?? 0,
    faded: y.year !== match.year,
    title: t('fi.chartTitleKm', {
      age: ageOf(y.year, match.sourceYear),
      year: y.year,
      p50: km(y.km?.p50 ?? 0),
      lo: km(y.km?.p25 ?? 0),
      hi: km(y.km?.p75 ?? 0)
    })
  }))
  const cntYears = countYears(match.byYear)
  const cntColumns: ChartColumn[] = cntYears.map(y => ({
    key: String(y.year),
    label: String(y.year),
    value: y.n,
    faded: y.year !== match.year,
    title: t('fi.chartTitleN', { year: y.year, age: ageOf(y.year, match.sourceYear), n: y.n.toLocaleString(locale) })
  }))
  const compact = (v: number): string => new Intl.NumberFormat(locale, { notation: 'compact' }).format(v)

  const colour = (key: string): string | null => t(`fi.colour.${key}`, { defaultValue: '' }) || null
  const body = (key: string): string | null => t(`fi.body.${key}`, { defaultValue: '' }) || null
  const gearbox = (key: string): string => t('fi.gearboxType', { key })
  const hasShares = [match.colours, match.bodyTypes, match.gearboxes].some(l => (l ?? []).length > 0)
  if (!mileage && kmColumns.length < 2 && cntColumns.length < 2 && !hasShares) return null

  return (
    <div className="mt-3 border-t border-[var(--color-border)] pt-3">
      <SectionHeader
        icon="🛣️"
        title={t('fi.title')}
        info={
          <InfoPopover label={t('fi.title')} title={t('fi.title')}>
            <div className="space-y-2 text-sm">
              <p>{t('fi.info', { name })}</p>
              <p className="text-[var(--color-muted)]">{t('fi.infoNotCurrent')}</p>
              <p className="text-[var(--color-muted)]">{t('fi.infoCounts')}</p>
              {!match.exactYear && (
                <p className="text-[var(--color-muted)]">{t('fi.nearYear', { year: match.year })}</p>
              )}
              {match.small && <p className="text-[var(--color-muted)]">⚠️ {t('fi.small', { n: match.n })}</p>}
              <p className="text-[var(--color-muted)]">{t('fi.infoCredit')}</p>
            </div>
          </InfoPopover>
        }
        open={open}
        onToggle={() => setOpen(v => !v)}
        showLabel={t('fi.show')}
        hideLabel={t('fi.hide')}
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
          <div className="mt-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <p className="text-xs text-[var(--color-muted)]">
              {t('fi.scope', { name, year: match.year, age, n: match.n.toLocaleString(locale) })}
            </p>
            {match.small && (
              <p className="mt-1 text-xs text-[var(--color-muted)]">⚠️ {t('fi.small', { n: match.n })}</p>
            )}

            {mileage?.p50 != null ? (
              <div className="mt-2">
                <p className="text-sm">
                  <span className="text-xl font-bold">{km(mileage.p50)}</span> {t('fi.unitKm')}{' '}
                  <span className="text-[var(--color-muted)]">{t('fi.atLastInspection')}</span>
                </p>
                {mileage.p25 != null && mileage.p75 != null && (
                  <p className="text-xs text-[var(--color-muted)]">
                    {t('fi.middleHalf', { lo: km(mileage.p25), hi: km(mileage.p75) })}
                  </p>
                )}
                {mileage.p25 != null && mileage.p75 != null && (
                  <SellerCheck key={name} p25={mileage.p25} p75={mileage.p75} locale={locale} />
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-[var(--color-muted)]">{t('fi.noKm')}</p>
            )}
            <p className="mt-1 text-xs text-[var(--color-muted)]">{t('fi.notCurrent')}</p>
            <StatCardButton spec={typicalKmSpec(match, locale, t)} />
          </div>

          {kmColumns.length >= 2 && (
            <figure className="mt-3">
              <figcaption className="text-sm font-medium">{t('fi.chartKm')}</figcaption>
              <ColumnChart
                columns={kmColumns}
                ariaLabel={t('fi.chartKmAria', { name })}
                formatTick={v => `${Math.round(v / 1000)}k`}
                labelEvery={labelStep(kmColumns.length)}
                labelFrom="start"
                height={200}
              />
              <p className="text-xs text-[var(--color-muted)]">{t('fi.chartKmNote')}</p>
            </figure>
          )}

          {cntColumns.length >= 2 && (
            <figure className="mt-3">
              <figcaption className="text-sm font-medium">{t('fi.chartCount')}</figcaption>
              <ColumnChart
                columns={cntColumns}
                ariaLabel={t('fi.chartCountAria', { name })}
                formatTick={compact}
                labelEvery={labelStep(cntColumns.length)}
                labelFrom="start"
                height={200}
              />
              <p className="text-xs text-[var(--color-muted)]">{t('fi.chartCountNote')}</p>
            </figure>
          )}

          {hasShares && (
            <div className="mt-3 divide-y divide-[var(--color-border)]">
              <ShareRow label={t('fi.colour')} items={match.colours} name={colour} />
              <ShareRow label={t('fi.body')} items={match.bodyTypes} name={body} />
              <ShareRow label={t('fi.gearbox')} items={match.gearboxes} name={gearbox} note={t('fi.gearboxNote')} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
