import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { AdminAiUsageResponse } from '@carplates/shared'

import Spinner from '@/components/ui/Spinner'
import { cn } from '@/lib/cn'
import { adminAiUsageQuery } from '@/lib/queries'
import { formatErrorCodes, formatPercent, formatTokens, percent, tokensPerMessage } from './helpers'

const TH = 'px-2 py-1 text-left font-medium'
const TD = 'px-2 py-1 align-top tabular-nums'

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

const COLUMNS = ['day', 'calls', 'budget', 'messages', 'tools', 'input', 'output', 'errors'] as const

function Report({ data }: { data: AdminAiUsageResponse }): ReactNode {
  const { t } = useTranslation()
  const { totals, budget } = data
  if (data.byDay.length === 0) {
    return <p className="text-sm text-[var(--color-muted)]">{t('admin.aiUsage.none', { days: data.days })}</p>
  }
  const today = data.byDay.find(row => row.day === data.today)
  const used = today?.requests ?? 0
  const perMessage = tokensPerMessage(totals.inputTokens, totals.outputTokens, totals.messages)
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <Stat
          label={t('admin.aiUsage.today')}
          value={`${used} / ${budget}`}
          hint={t('admin.aiUsage.todayHint', { left: Math.max(0, budget - used), budget, day: data.today })}
        />
        <Stat
          label={t('admin.aiUsage.window')}
          value={String(totals.requests)}
          hint={t('admin.aiUsage.windowHint', { messages: totals.messages, tools: totals.toolCalls })}
        />
        <Stat label={t('admin.aiUsage.input')} value={formatTokens(totals.inputTokens)} />
        <Stat
          label={t('admin.aiUsage.output')}
          value={formatTokens(totals.outputTokens)}
          hint={perMessage === null ? undefined : t('admin.aiUsage.perMessage', { n: formatTokens(perMessage) })}
        />
        <Stat label={t('admin.aiUsage.errors')} value={String(totals.errors)} />
      </dl>
      <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
        <table className="w-full text-sm">
          <caption className="sr-only">{t('admin.aiUsage.byDay')}</caption>
          <thead className="bg-[var(--color-bg)] text-xs">
            <tr>
              {COLUMNS.map(key => (
                <th key={key} scope="col" className={TH}>
                  {t(`admin.aiUsage.col.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.byDay.map(row => (
              <tr key={row.day} className="border-t border-[var(--color-border)]">
                <th scope="row" className={cn(TD, 'text-left font-normal whitespace-nowrap')}>
                  {row.day}
                </th>
                <td className={TD}>{row.requests}</td>
                <td className={TD}>{formatPercent(percent(row.requests, budget))}</td>
                <td className={TD}>{row.messages}</td>
                <td className={TD}>{row.toolCalls}</td>
                <td className={TD}>{formatTokens(row.inputTokens)}</td>
                <td className={TD}>{formatTokens(row.outputTokens)}</td>
                <td className={cn(TD, 'font-mono text-xs')}>{formatErrorCodes(row.errorsByCode)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

type Props = { days: number }

/** Daily Gemini counters (`app.ai_usage`) against `AI_DAILY_BUDGET`, above the trace-based quality numbers. */
export default function AiUsageSection({ days }: Props): ReactNode {
  const { t } = useTranslation()
  const usage = useQuery(adminAiUsageQuery(days))
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{t('admin.aiUsage.title')}</h3>
      <p className="text-xs text-[var(--color-muted)]">{t('admin.aiUsage.note')}</p>
      {usage.isError ? (
        <p role="alert" className="text-red-600 dark:text-red-400">
          {t('result.error')}
        </p>
      ) : usage.data ? (
        <Report data={usage.data} />
      ) : (
        <Spinner />
      )}
    </section>
  )
}
