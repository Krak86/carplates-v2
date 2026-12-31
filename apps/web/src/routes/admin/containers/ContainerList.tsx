import { Fragment, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AdminContainers } from '@carplates/shared'

import Card from '@/components/ui/Card'
import { cn } from '@/lib/cn'
import { formatDuration } from '@/routes/admin/formatDuration'
import { catalogId } from './catalog'
import Chevron from './Chevron'
import Collapse from './Collapse'
import ContainerDetails from './ContainerDetails'
import { buildRows, imageTag, sections, statusOf, VIEWS } from './helpers'
import type { Row, Status, View } from './helpers'
import RequestFlow from './RequestFlow'

/** The host script writes once a minute: older than this means the check itself has stopped. */
const STALE_MS = 3 * 60_000

const FAILING = 'font-semibold text-red-600 dark:text-red-400'
const MUTED = 'text-[var(--color-muted)]'
const STATUS_CLASS: Record<Status, string> = {
  ok: 'text-green-700 dark:text-green-400',
  starting: 'text-amber-700 dark:text-amber-400',
  unhealthy: FAILING,
  restarting: FAILING,
  stopped: FAILING,
  missing: FAILING,
  idle: MUTED,
  onDemand: MUTED,
  localOnly: MUTED,
  noData: MUTED
}

const COLUMNS = ['container', 'containerStatus', 'containerUptime', 'containerRestarts', 'containerVersion'] as const

type RowProps = { row: Row; now: number; open: boolean; focused: boolean; onToggle: () => void }

function ContainerRow({ row, now, open, focused, onToggle }: RowProps): ReactNode {
  const { t } = useTranslation()
  const { name, container: c } = row
  const status = statusOf(row)
  const uptime = c?.state === 'running' && c.startedAt ? formatDuration((now - Date.parse(c.startedAt)) / 1000) : '-'
  const detailsId = `container-${name}`
  const ref = useRef<HTMLTableRowElement>(null)

  useEffect(() => {
    if (!focused) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ref.current?.scrollIntoView?.({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  }, [focused])

  return (
    <Fragment>
      <tr ref={ref} className="scroll-mt-24 border-t border-[var(--color-border)]">
        <th scope="row" className="py-2 pr-3 font-medium">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={detailsId}
            className="flex cursor-pointer items-center gap-1.5 text-left"
          >
            <Chevron open={open} />
            {name}
          </button>
        </th>
        <td className={`py-2 pr-3 ${STATUS_CLASS[status]}`}>{t(`admin.server.containerState.${status}`)}</td>
        <td className="py-2 pr-3 tabular-nums">{uptime}</td>
        <td className="py-2 pr-3 text-right tabular-nums">{c?.restarts ?? '-'}</td>
        <td className="py-2 font-mono text-xs">{c ? imageTag(c.image) : '-'}</td>
      </tr>
      <tr>
        <td colSpan={COLUMNS.length}>
          <Collapse id={detailsId} open={open}>
            <ContainerDetails {...row} />
          </Collapse>
        </td>
      </tr>
    </Fragment>
  )
}

type Props = { containers: AdminContainers; now: number; focus?: string | undefined }

export default function ContainerList({ containers, now, focus }: Props): ReactNode {
  const { t } = useTranslation()
  const [view, setView] = useState<View>('groups')
  const rows = buildRows(containers.services)
  // The running colour of the api, not the idle one.
  const target = rows
    .filter(r => catalogId(r.name) === focus)
    .sort((a, b) => Number(!a.container?.ok) - Number(!b.container?.ok))[0]
  const [open, setOpen] = useState<readonly string[]>(target ? [target.name] : [])
  const checkedAt = new Date(containers.checkedAt)
  const expected = containers.services.filter(c => c.expected)
  const toggle = (name: string): void => setOpen(open.includes(name) ? open.filter(n => n !== name) : [...open, name])

  return (
    <Card className="overflow-x-auto">
      <h2 className="mb-1 font-semibold">{t('admin.server.containers')}</h2>
      <p className="mb-3 text-xs text-[var(--color-muted)] tabular-nums">
        {t('admin.server.containersChecked', { time: checkedAt.toLocaleTimeString() })} ·{' '}
        {t('admin.server.containersRunning', { ok: expected.filter(c => c.ok).length, total: expected.length })}
      </p>
      {now - checkedAt.getTime() > STALE_MS && (
        <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">
          {t('admin.server.containersStale', { time: checkedAt.toLocaleString() })}
        </p>
      )}
      <RequestFlow />
      <div className="mb-2 flex gap-2 text-xs">
        {VIEWS.map(v => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={cn(
              'cursor-pointer rounded-md border border-[var(--color-border)] px-2 py-1',
              view === v && 'bg-[var(--color-primary)] text-white'
            )}
          >
            {t(`admin.server.view.${v}`)}
          </button>
        ))}
      </div>
      <table className="w-full text-left text-sm">
        <thead className="text-[var(--color-muted)]">
          <tr>
            {COLUMNS.map(column => (
              <th
                key={column}
                scope="col"
                className={cn('py-2 pr-3 font-medium', column === 'containerRestarts' && 'text-right')}
              >
                {t(`admin.server.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sections(rows, view).map(section => (
            <Fragment key={section.group ?? view}>
              {section.group && (
                <tr>
                  <td colSpan={COLUMNS.length} className="pt-4 pb-1 text-xs font-semibold uppercase">
                    {t(`admin.server.group.${section.group}`)}
                  </td>
                </tr>
              )}
              {section.rows.map(row => (
                <ContainerRow
                  key={row.name}
                  row={row}
                  now={now}
                  open={open.includes(row.name)}
                  focused={row.name === target?.name}
                  onToggle={() => toggle(row.name)}
                />
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
