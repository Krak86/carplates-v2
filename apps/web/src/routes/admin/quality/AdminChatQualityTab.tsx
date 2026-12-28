import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { QUALITY_DAY_OPTIONS } from '@carplates/shared'
import type { AdminChatQualityResponse } from '@carplates/shared'

import Card from '@/components/ui/Card'
import Spinner from '@/components/ui/Spinner'
import AiUsageSection from './AiUsageSection'
import { formatMs, formatPercent, qualityRates } from './helpers'
import { ByDayTable, DownvotedTable, ErrorsTable, FallbacksTable, ProvidersTable } from './QualityTables'
import { useChatQualityActions } from './use-chat-quality-actions'

const CONTROL = 'rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm'

type StatProps = { label: string; value: string; hint?: string }

function Stat({ label, value, hint }: StatProps): ReactNode {
  return (
    <div className="rounded-lg border border-[var(--color-border)] px-3 py-2">
      <dt className="text-xs text-[var(--color-muted)]">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-[var(--color-muted)] tabular-nums">{hint}</dd>}
    </div>
  )
}

type SectionProps = { title: string; empty: string; isEmpty: boolean; children: ReactNode }

function Section({ title, empty, isEmpty, children }: SectionProps): ReactNode {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {isEmpty ? <p className="text-sm text-[var(--color-muted)]">{empty}</p> : children}
    </section>
  )
}

function Report({ data }: { data: AdminChatQualityResponse }): ReactNode {
  const { t } = useTranslation()
  const { totals } = data
  if (totals.answers === 0) {
    return <p className="text-sm text-[var(--color-muted)]">{t('admin.quality.none', { days: data.days })}</p>
  }
  const rates = qualityRates(totals)
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <Stat
          label={t('admin.quality.answers')}
          value={String(totals.answers)}
          hint={t('admin.quality.errorsHint', { n: totals.errors })}
        />
        <Stat
          label={t('admin.quality.ratings')}
          value={`${totals.up} / ${totals.down}`}
          hint={t('admin.quality.downShare', { share: formatPercent(rates.downShare), rated: totals.rated })}
        />
        <Stat
          label={t('admin.quality.firstToken')}
          value={`${formatMs(totals.p50FirstToken)} / ${formatMs(totals.p95FirstToken)}`}
          hint={t('admin.quality.p50p95')}
        />
        <Stat
          label={t('admin.quality.done')}
          value={`${formatMs(totals.p50Done)} / ${formatMs(totals.p95Done)}`}
          hint={t('admin.quality.p50p95')}
        />
        <Stat
          label={t('admin.quality.toolErrors')}
          value={formatPercent(rates.toolErrorRate)}
          hint={t('admin.quality.toolHint', { errors: totals.toolErrors, calls: totals.toolCalls })}
        />
        <Stat
          label={t('admin.quality.clickThrough')}
          value={formatPercent(rates.clickThrough)}
          hint={t('admin.quality.clickHint', { clicks: totals.citedClicks, answers: totals.withSources })}
        />
      </dl>
      {data.byProvider && (
        <Section title={t('admin.quality.byProvider')} empty="" isEmpty={false}>
          <ProvidersTable rows={data.byProvider} />
        </Section>
      )}
      {data.fallbacks && (
        <Section
          title={t('admin.quality.fallbacks')}
          empty={t('admin.quality.noFallbacks')}
          isEmpty={data.fallbacks.length === 0}
        >
          <FallbacksTable rows={data.fallbacks} />
        </Section>
      )}
      <Section title={t('admin.quality.byDay')} empty="" isEmpty={false}>
        <ByDayTable rows={data.byDay} />
      </Section>
      <Section
        title={t('admin.quality.errorsByDay')}
        empty={t('admin.quality.noErrors')}
        isEmpty={data.errorsByDay.length === 0}
      >
        <ErrorsTable rows={data.errorsByDay} />
      </Section>
      <Section
        title={t('admin.quality.downvoted')}
        empty={t('admin.quality.noDownvoted')}
        isEmpty={data.downvoted.length === 0}
      >
        <p className="text-xs text-[var(--color-muted)]">{t('admin.quality.downvotedHint')}</p>
        <DownvotedTable rows={data.downvoted} />
      </Section>
    </div>
  )
}

export default function AdminChatQualityTab(): ReactNode {
  const { t } = useTranslation()
  const { days, quality, setDays } = useChatQualityActions()

  const body = ((): ReactNode => {
    if (quality.isError) {
      return (
        <p role="alert" className="text-red-600 dark:text-red-400">
          {t('result.error')}
        </p>
      )
    }
    if (!quality.data) return <Spinner />
    return <Report data={quality.data} />
  })()

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="quality-days" className="text-sm">
            {t('admin.quality.window')}
          </label>
          <select id="quality-days" value={days} onChange={e => setDays(Number(e.target.value))} className={CONTROL}>
            {QUALITY_DAY_OPTIONS.map(option => (
              <option key={option} value={option}>
                {t('admin.quality.daysOption', { n: option })}
              </option>
            ))}
          </select>
        </div>
        {quality.data && quality.data.mode !== undefined && (
          <p className="text-sm">
            {t('admin.quality.mode', { mode: t(`admin.quality.modeName.${quality.data.mode ?? 'off'}`) })}
          </p>
        )}
        <p className="text-xs text-[var(--color-muted)]">{t('admin.quality.privacy')}</p>
      </Card>
      <Card>
        <AiUsageSection days={days} />
      </Card>
      {body}
    </div>
  )
}
