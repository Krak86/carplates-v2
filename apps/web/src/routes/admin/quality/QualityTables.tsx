import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  AdminChatDownvoted,
  AdminChatQualityDay,
  AdminChatQualityError,
  AdminChatQualityFallback,
  AdminChatQualityProvider
} from '@carplates/shared'

import CopyButton from '@/components/CopyButton'
import { cn } from '@/lib/cn'
import { formatMs, shortId } from './helpers'

const TH = 'px-2 py-1 text-left font-medium'
const TD = 'px-2 py-1 align-top'
const WRAP = 'overflow-x-auto rounded-lg border border-[var(--color-border)]'
const HEAD = 'bg-[var(--color-bg)] text-xs'

type ColumnsProps = { keys: string[] }

function Head({ keys }: ColumnsProps): ReactNode {
  const { t } = useTranslation()
  return (
    <thead className={HEAD}>
      <tr>
        {keys.map(key => (
          <th key={key} scope="col" className={TH}>
            {t(`admin.quality.col.${key}`)}
          </th>
        ))}
      </tr>
    </thead>
  )
}

export function ByDayTable({ rows }: { rows: AdminChatQualityDay[] }): ReactNode {
  const { t } = useTranslation()
  return (
    <div className={WRAP}>
      <table className="w-full text-sm">
        <caption className="sr-only">{t('admin.quality.byDay')}</caption>
        <Head keys={['day', 'answers', 'up', 'down', 'errors', 'clicks']} />
        <tbody>
          {rows.map(row => (
            <tr key={row.day} className="border-t border-[var(--color-border)] tabular-nums">
              <th scope="row" className={cn(TD, 'text-left font-normal whitespace-nowrap')}>
                {row.day}
              </th>
              <td className={TD}>{row.answers}</td>
              <td className={TD}>{row.up}</td>
              <td className={TD}>{row.down}</td>
              <td className={TD}>{row.errors}</td>
              <td className={TD}>{row.citedClicks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ErrorsTable({ rows }: { rows: AdminChatQualityError[] }): ReactNode {
  const { t } = useTranslation()
  return (
    <div className={WRAP}>
      <table className="w-full text-sm">
        <caption className="sr-only">{t('admin.quality.errorsByDay')}</caption>
        <Head keys={['day', 'code', 'count']} />
        <tbody>
          {rows.map(row => (
            <tr key={`${row.day}/${row.code}`} className="border-t border-[var(--color-border)] tabular-nums">
              <th scope="row" className={cn(TD, 'text-left font-normal whitespace-nowrap')}>
                {row.day}
              </th>
              <td className={cn(TD, 'font-mono')}>{row.code}</td>
              <td className={TD}>{row.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ProvidersTable({ rows }: { rows: AdminChatQualityProvider[] }): ReactNode {
  const { t } = useTranslation()
  return (
    <div className={WRAP}>
      <table className="w-full text-sm">
        <caption className="sr-only">{t('admin.quality.byProvider')}</caption>
        <Head keys={['provider', 'answers', 'medianFirst']} />
        <tbody>
          {rows.map(row => (
            <tr key={row.provider ?? 'none'} className="border-t border-[var(--color-border)] tabular-nums">
              <th scope="row" className={cn(TD, 'text-left font-normal')}>
                {t(`admin.quality.provider.${row.provider ?? 'none'}`)}
              </th>
              <td className={TD}>{row.answers}</td>
              <td className={TD}>{formatMs(row.p50FirstToken)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function FallbacksTable({ rows }: { rows: AdminChatQualityFallback[] }): ReactNode {
  const { t } = useTranslation()
  return (
    <div className={WRAP}>
      <table className="w-full text-sm">
        <caption className="sr-only">{t('admin.quality.fallbacks')}</caption>
        <Head keys={['fallback', 'count']} />
        <tbody>
          {rows.map(row => (
            <tr key={row.reason} className="border-t border-[var(--color-border)] tabular-nums">
              <th scope="row" className={cn(TD, 'text-left font-normal')}>
                {t(`admin.quality.fallback.${row.reason}`)}
              </th>
              <td className={TD}>{row.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function DownvotedTable({ rows }: { rows: AdminChatDownvoted[] }): ReactNode {
  const { t } = useTranslation()
  return (
    <div className={WRAP}>
      <table className="w-full text-sm">
        <caption className="sr-only">{t('admin.quality.downvoted')}</caption>
        <Head keys={['id', 'day', 'lang', 'reason', 'chunks', 'tools', 'first', 'done']} />
        <tbody>
          {rows.map(row => (
            <tr key={row.id} className="border-t border-[var(--color-border)]">
              <td className={cn(TD, 'font-mono whitespace-nowrap')}>
                {shortId(row.id)}
                <CopyButton text={row.id} label={t('admin.quality.copyId')} className="ml-1 align-middle" />
              </td>
              <td className={cn(TD, 'whitespace-nowrap tabular-nums')}>{row.day}</td>
              <td className={TD}>{row.lang}</td>
              <td className={TD}>{row.reason ? t(`admin.quality.reason.${row.reason}`) : '-'}</td>
              <td className={cn(TD, 'font-mono text-xs break-all')}>
                {row.chunkIds.length ? row.chunkIds.join(', ') : '-'}
              </td>
              <td className={cn(TD, 'text-xs')}>
                {row.tools.length === 0
                  ? '-'
                  : row.tools.map((tool, i) => (
                      <span key={`${tool.name}-${i}`} className="mr-2 inline-block whitespace-nowrap">
                        {tool.name} {tool.ms} ms
                        {!tool.ok && (
                          <span className="ml-1 text-red-700 dark:text-red-400">
                            <span aria-hidden>✗</span>
                            <span className="sr-only">{t('admin.quality.toolFailed')}</span>
                          </span>
                        )}
                      </span>
                    ))}
              </td>
              <td className={cn(TD, 'whitespace-nowrap tabular-nums')}>{formatMs(row.msFirstToken)}</td>
              <td className={cn(TD, 'whitespace-nowrap tabular-nums')}>{formatMs(row.msDone)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
